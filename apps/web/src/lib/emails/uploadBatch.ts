import "server-only";

import { randomUUID } from "node:crypto";
import { waitUntil } from "@vercel/functions";

import { featureAllowed } from "@/features/billing/server/assertPlanLimit";
import { linkNotificationEnabled } from "@/lib/emails/notifyLink";
import { redis } from "@/lib/redis";
import {
  deleteIfOwner,
  mergeDocName,
  mergeRequestTitle,
} from "@/lib/redisScripts";

export type UploadBatchOperation = "create" | "replace" | "version" | "delete";

type UploadBatch = {
  linkId: string;
  organizationId: string;
  count: number;
  /** The first file's id: a one-file batch links straight to it. */
  sampleDocId: string | null;
  sampleDocName: string | null;
  docNames: string[];
  viewerEmail: string | null;
  viewerName: string | null;
  viewerId: string | null;
  occurredAt: string;
  lastAddedAt: number;
  operation: UploadBatchOperation;
  requestTitle: string | null;
};

const BATCH_KEY = "upload-notify:";
const FLUSHED_KEY = "upload-notify-flushed:";
const FLUSH_CLAIM_KEY = "upload-notify-flushing:";
/** Per-link index of batch ids with unflushed state (recovery without SCAN). */
const LINK_BATCH_KEY = "upload-notify-link:";
const TTL_SEC = 60 * 60;
const UPLOAD_BATCH_IDLE_MS = 45_000;
/** Claim TTL: released in `finally`; long enough for a slow send. */
const FLUSH_CLAIM_TTL_MS = 5 * 60 * 1000;

type MemoryEntry = { value: UploadBatch; expiresAtMs: number };
type FlushClaim = { token: string; expiresAtMs: number };
const memoryBatches = new Map<string, MemoryEntry>();
const memoryFlushed = new Map<string, number>();
const memoryFlushing = new Map<string, FlushClaim>();
const memoryLinkBatches = new Map<string, Set<string>>();
let lastSweepMs = 0;
const SWEEP_MIN_INTERVAL_MS = 60_000;

function batchKey(linkId: string, batchId: string): string {
  return `${linkId}:${batchId}`;
}

function redisBatchKey(linkId: string, batchId: string): string {
  return BATCH_KEY + batchKey(linkId, batchId);
}

function redisFlushedKey(linkId: string, batchId: string): string {
  return FLUSHED_KEY + batchKey(linkId, batchId);
}

function pruneMemory(nowMs = Date.now()): void {
  if (memoryBatches.size > 200) {
    for (const [k, v] of memoryBatches) {
      if (v.expiresAtMs <= nowMs) memoryBatches.delete(k);
    }
  }
  // A long-lived process would otherwise keep one entry per flushed batch.
  for (const [k, exp] of memoryFlushed) {
    if (exp <= nowMs) memoryFlushed.delete(k);
  }
  for (const [k, exp] of memoryFlushing) {
    if (exp.expiresAtMs <= nowMs) memoryFlushing.delete(k);
  }
  // Flushed links leave empty index sets behind; drop them.
  for (const [linkId, set] of memoryLinkBatches) {
    if (set.size === 0) memoryLinkBatches.delete(linkId);
  }
}

function parseStoredDocNames(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((v): v is string => typeof v === "string");
  }
  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (Array.isArray(parsed)) {
        return parsed.filter((v): v is string => typeof v === "string");
      }
    } catch {
      return [];
    }
  }
  return [];
}

export function parseUploadBatchId(
  metadata: Record<string, unknown> | undefined,
): string | null {
  const raw = metadata?.["uploadBatchId"] ?? metadata?.["upload_batch_id"];
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

async function getUploadBatch(
  linkId: string,
  batchId: string,
): Promise<UploadBatch | null> {
  const key = batchKey(linkId, batchId);
  const cached = memoryBatches.get(key);
  if (cached) {
    if (cached.expiresAtMs <= Date.now()) {
      memoryBatches.delete(key);
    } else {
      return cached.value;
    }
  }
  if (!redis) return null;
  const fromHash = await readRedisBatch(linkId, batchId);
  if (fromHash) {
    memoryBatches.set(key, {
      value: fromHash,
      expiresAtMs: Date.now() + TTL_SEC * 1000,
    });
    return fromHash;
  }
  return null;
}

async function saveUploadBatch(
  state: UploadBatch,
  batchId: string,
): Promise<void> {
  const key = batchKey(state.linkId, batchId);
  const now = Date.now();
  pruneMemory(now);
  memoryBatches.set(key, {
    value: state,
    expiresAtMs: now + TTL_SEC * 1000,
  });
}

async function isBatchFlushed(
  linkId: string,
  batchId: string,
): Promise<boolean> {
  const key = batchKey(linkId, batchId);
  const flushedAt = memoryFlushed.get(key);
  if (flushedAt && flushedAt > Date.now()) return true;
  if (!redis) return false;
  const flushed = await redis.get(redisFlushedKey(linkId, batchId));
  return flushed === "1";
}

function linkIndexKey(linkId: string): string {
  return LINK_BATCH_KEY + linkId;
}

async function markBatchFlushed(
  linkId: string,
  batchId: string,
): Promise<void> {
  const key = batchKey(linkId, batchId);
  pruneMemory();
  memoryFlushed.set(key, Date.now() + TTL_SEC * 1000);
  memoryBatches.delete(key);
  const linkSet = memoryLinkBatches.get(linkId);
  linkSet?.delete(batchId);
  if (linkSet && linkSet.size === 0) memoryLinkBatches.delete(linkId);
  if (!redis) return;
  await Promise.all([
    redis.set(redisFlushedKey(linkId, batchId), "1", { ex: TTL_SEC }),
    redis.del(redisBatchKey(linkId, batchId)),
    redis.srem(linkIndexKey(linkId), batchId),
  ]);
}

async function linkBatchIds(linkId: string): Promise<string[]> {
  const ids = new Set<string>();
  memoryLinkBatches.get(linkId)?.forEach((id) => ids.add(id));
  if (redis) {
    try {
      const members = await redis.smembers<string[]>(linkIndexKey(linkId));
      for (const member of members) {
        if (typeof member === "string" && member) ids.add(member);
      }
    } catch {
      // Sweep is best-effort; the idle timer and force-flush still apply.
    }
  }
  return [...ids];
}

/** Flushes idle batches; heals the restart gap when the timer died. */
async function sweepStaleUploadBatches(linkId: string): Promise<number> {
  const batchIds = await linkBatchIds(linkId);
  const results = await Promise.allSettled(
    batchIds.map((batchId) => flushUploadBatch(linkId, batchId)),
  );
  return results.filter((r) => r.status === "fulfilled" && r.value).length;
}

function scheduleSweep(linkId: string): void {
  const now = Date.now();
  if (now - lastSweepMs < SWEEP_MIN_INTERVAL_MS) return;
  lastSweepMs = now;
  waitUntil(
    sweepStaleUploadBatches(linkId).catch((error: unknown) => {
      console.warn("[upload-batch] stale sweep failed", error);
    }),
  );
}

async function claimFlush(
  linkId: string,
  batchId: string,
): Promise<string | null> {
  const key = batchKey(linkId, batchId);
  const now = Date.now();
  const existing = memoryFlushing.get(key);
  if (existing && existing.expiresAtMs > now) return null;

  const token = randomUUID();
  memoryFlushing.set(key, {
    token,
    expiresAtMs: now + FLUSH_CLAIM_TTL_MS,
  });

  if (!redis) return token;
  try {
    const claimed = await redis.set(FLUSH_CLAIM_KEY + key, token, {
      nx: true,
      ex: Math.ceil(FLUSH_CLAIM_TTL_MS / 1000),
    });
    if (!claimed) {
      memoryFlushing.delete(key);
      return null;
    }
    return token;
  } catch {
    // Redis down: flush locally under the memory claim instead of
    // aborting — cross-process overlap is deduped by notification keys,
    // while aborting loses the batch until Redis recovers.
    return token;
  }
}

async function releaseFlushClaim(
  linkId: string,
  batchId: string,
  token: string,
): Promise<void> {
  const key = batchKey(linkId, batchId);
  const held = memoryFlushing.get(key);
  if (held?.token === token) memoryFlushing.delete(key);
  if (!redis) return;
  try {
    // Compare-and-delete: a slow worker must not release a claim another
    // worker has since taken, which would let two workers send the batch.
    await deleteIfOwner(redis, FLUSH_CLAIM_KEY + key, token);
  } catch {
    // Claim TTL eventually clears it; safe to ignore.
  }
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

async function readRedisBatch(
  linkId: string,
  batchId: string,
): Promise<UploadBatch | null> {
  if (!redis) return null;
  const raw = await redis.hgetall<Record<string, unknown>>(
    redisBatchKey(linkId, batchId),
  );
  if (!raw || Object.keys(raw).length === 0) return null;
  const count = Number(raw["count"] ?? 0);
  if (!Number.isFinite(count) || count <= 0) return null;
  const lastAddedAt = Number(raw["lastAddedAt"] ?? 0);
  const sampleDocName =
    asString(raw["sampleDocName"]) ??
    asString(raw["sampleDocumentName"]) ??
    null;
  const docNames = parseStoredDocNames(raw["docNames"])
    ["flatMap"]((name) => {
      const trimmed = name.trim();
      return trimmed ? [trimmed] : [];
    })
    ["slice"](0, 10);
  const requestTitle =
    !("requestTitle" in raw) || raw["requestTitle"] == null
      ? null
      : raw["requestTitle"] === ""
        ? ""
        : asString(raw["requestTitle"]);

  return {
    linkId: asString(raw["linkId"]) ?? linkId,
    organizationId: asString(raw["organizationId"]) ?? "",
    count,
    sampleDocId: asString(raw["sampleDocId"]),
    sampleDocName,
    docNames,
    viewerEmail: asString(raw["viewerEmail"]),
    viewerName: asString(raw["viewerName"]),
    viewerId: asString(raw["viewerId"]),
    occurredAt: asString(raw["occurredAt"]) ?? new Date().toISOString(),
    lastAddedAt: Number.isFinite(lastAddedAt) ? lastAddedAt : Date.now(),
    operation:
      raw["operation"] === "replace" ||
      raw["operation"] === "version" ||
      raw["operation"] === "delete"
        ? raw["operation"]
        : "create",
    requestTitle,
  };
}

function mergeRequestTitleValues(
  existing: string | null | undefined,
  incoming: string | null | undefined,
  isFirst: boolean,
): string | null {
  const next = incoming?.trim() || null;
  if (isFirst) return next;
  if (existing === "") return "";
  const prev = existing?.trim() || null;
  if (prev === next) return prev;
  return "";
}

async function trackUploadBatch(input: {
  linkId: string;
  organizationId: string;
  batchId: string;
  documentId: string;
  documentName: string;
  viewerEmail?: string | null | undefined;
  viewerName?: string | null | undefined;
  viewerId?: string | null | undefined;
  operation?: UploadBatchOperation | undefined;
  requestTitle?: string | null | undefined;
}): Promise<void> {
  const now = Date.now();
  const redisKey = redisBatchKey(input.linkId, input.batchId);
  const name = input.documentName.trim();
  const operation = input.operation ?? "create";
  const incomingRequestTitle = input.requestTitle?.trim() || null;

  if (redis) {
    // Claim the batch viewer atomically BEFORE incrementing: check-then-act
    // after hincrby let a second viewer slip in before the bound was set.
    const viewer = input.viewerId?.trim();
    if (viewer) {
      const boundKey = `${redisKey}:viewer`;
      const claimed = await redis.set(boundKey, viewer, {
        nx: true,
        ex: TTL_SEC,
      });
      if (!claimed) {
        const bound = await redis.get(boundKey);
        if (
          typeof bound === "string" &&
          bound.trim() &&
          bound.trim() !== viewer
        ) {
          throw new Error("Upload batch viewer mismatch");
        }
      }
      await redis.expire(boundKey, TTL_SEC);
    }
    const count = await redis.hincrby(redisKey, "count", 1);
    // New files re-arm without disturbing an in-flight claim.
    await redis.del(redisFlushedKey(input.linkId, input.batchId));

    if (count === 1) {
      await redis.hset(redisKey, {
        linkId: input.linkId,
        organizationId: input.organizationId,
        sampleDocId: input.documentId,
        sampleDocName: name || "",
        viewerEmail: input.viewerEmail?.trim() || "",
        viewerName: input.viewerName?.trim() || "",
        viewerId: input.viewerId?.trim() || "",
        occurredAt: new Date(now).toISOString(),
        operation,
        ...(incomingRequestTitle ? { requestTitle: incomingRequestTitle } : {}),
      });
    }

    if (name) {
      try {
        await mergeDocName(redis, redisKey, name);
      } catch {
        const rawNames = await redis.hget(redisKey, "docNames");
        const docNames = parseStoredDocNames(rawNames)
          .flatMap((v) => {
            const trimmed = v.trim();
            return trimmed ? [trimmed] : [];
          })
          .slice(0, 10);
        const next = [...docNames];
        if (!next.includes(name) && next.length < 10) {
          next.push(name);
          await redis.hset(redisKey, { docNames: JSON.stringify(next) });
        }
      }
    }

    if (count > 1) {
      try {
        await mergeRequestTitle(redis, redisKey, incomingRequestTitle ?? "");
      } catch {
        const prior = await redis.hget(redisKey, "requestTitle");
        const priorTitle =
          prior === ""
            ? ""
            : typeof prior === "string"
              ? prior.trim() || null
              : null;
        const merged = mergeRequestTitleValues(
          priorTitle,
          incomingRequestTitle,
          false,
        );
        await redis.hset(redisKey, {
          requestTitle: merged === null ? "" : merged,
        });
      }
    }

    await redis.hset(redisKey, { lastAddedAt: String(now) });
    await redis.expire(redisKey, TTL_SEC);
    await redis.sadd(linkIndexKey(input.linkId), input.batchId);
    await redis.expire(linkIndexKey(input.linkId), TTL_SEC);

    const parsed = await readRedisBatch(input.linkId, input.batchId);
    if (parsed) {
      const key = batchKey(input.linkId, input.batchId);
      memoryBatches.set(key, {
        value: parsed,
        expiresAtMs: now + TTL_SEC * 1000,
      });
    }
    scheduleSweep(input.linkId);
    return;
  }

  const existing = await getUploadBatch(input.linkId, input.batchId);
  const incomingViewerId = input.viewerId?.trim() || null;
  if (
    existing?.viewerId &&
    incomingViewerId &&
    existing.viewerId !== incomingViewerId
  ) {
    throw new Error("Upload batch viewer mismatch");
  }
  const occurredAt = existing?.occurredAt ?? new Date(now).toISOString();
  const prevNames = existing?.docNames ?? [];
  const docNames =
    name && prevNames.length < 10 && !prevNames.includes(name)
      ? [...prevNames, name].slice(0, 10)
      : prevNames.slice(0, 10);

  // Re-arm after tracking; keep the in-flight claim.
  memoryFlushed.delete(batchKey(input.linkId, input.batchId));

  const state: UploadBatch = {
    linkId: input.linkId,
    organizationId: input.organizationId,
    count: (existing?.count ?? 0) + 1,
    sampleDocId: existing?.sampleDocId ?? input.documentId,
    sampleDocName: existing?.sampleDocName ?? (name || null),
    docNames,
    viewerEmail: existing?.viewerEmail ?? input.viewerEmail?.trim() ?? null,
    viewerName: existing?.viewerName ?? input.viewerName?.trim() ?? null,
    viewerId: existing?.viewerId ?? input.viewerId?.trim() ?? null,
    occurredAt,
    lastAddedAt: now,
    operation: existing?.operation ?? operation,
    requestTitle: mergeRequestTitleValues(
      existing?.requestTitle,
      incomingRequestTitle,
      !existing,
    ),
  };

  await saveUploadBatch(state, input.batchId);
  const set = memoryLinkBatches.get(input.linkId) ?? new Set<string>();
  set.add(input.batchId);
  memoryLinkBatches.set(input.linkId, set);

  scheduleSweep(input.linkId);
}

export async function flushUploadBatch(
  linkId: string,
  batchId: string,
  opts?: { force?: boolean | undefined },
): Promise<boolean> {
  if (await isBatchFlushed(linkId, batchId)) {
    return false;
  }

  // Claim before the idle check so concurrent flushes cannot both pass it and send.
  const claim = await claimFlush(linkId, batchId);
  if (!claim) {
    return false;
  }

  try {
    const state = await getUploadBatch(linkId, batchId);
    if (!state || state.count <= 0 || state.linkId !== linkId) {
      return false;
    }

    if (!opts?.force) {
      const idleMs = Date.now() - state.lastAddedAt;
      if (idleMs < UPLOAD_BATCH_IDLE_MS) {
        return false;
      }
    }

    const { notifyUpload } = await import("@/lib/emails/notifyUpload");
    // Channels are independent: a Resend failure must not suppress the in-app
    // row (or vice versa). Both dedupe retries: Resend key + notification index.
    const [emailResult, inAppResult] = await Promise.allSettled([
      notifyUpload({
        linkId: state.linkId,
        organizationId: state.organizationId,
        documentCount: state.count,
        documentName: state.sampleDocName,
        documentNames: state.docNames,
        viewerEmail: state.viewerEmail,
        viewerName: state.viewerName,
        occurredAt: state.occurredAt,
        operation: state.operation,
        documentId: state.count === 1 ? state.sampleDocId : null,
        requestTitle:
          state.requestTitle && state.requestTitle.length > 0
            ? state.requestTitle
            : null,
      }),
      (async () => {
        const { emit, notifyUploadBatch } =
          await import("@/features/notifications/server/emitters");
        // emit() returns false instead of throwing: surface it as a
        // rejection so the both-channels-failed path keeps the batch.
        const delivered = await emit("upload:batch", () =>
          notifyUploadBatch({
            linkId: state.linkId,
            organizationId: state.organizationId,
            batchId,
            occurredAt: state.occurredAt,
            documentCount: state.count,
            documentId: state.count === 1 ? state.sampleDocId : null,
            operation: state.operation,
            viewerEmail: state.viewerEmail,
            viewerName: state.viewerName,
          }),
        );
        if (!delivered) {
          throw new Error("In-app upload batch notification failed");
        }
      })(),
    ]);
    for (const [channel, result] of [
      ["email", emailResult],
      ["in-app", inAppResult],
    ] as const) {
      if (result.status === "rejected") {
        console.error(
          `[upload-batch] ${channel} notification failed`,
          result.reason,
        );
      }
    }

    if (
      emailResult.status === "rejected" ||
      inAppResult.status === "rejected"
    ) {
      // Partial failure: keep the batch claimable so the sweep retries the
      // failed channel; the succeeded channel dedupes on retry (Resend
      // idempotency key + notification dedupe index).
      return false;
    }

    // Re-read before clearing so in-flight files get their own email.
    const current = await getUploadBatch(linkId, batchId);
    if (
      current &&
      (current.count !== state.count ||
        current.lastAddedAt !== state.lastAddedAt)
    ) {
      return true;
    }

    await markBatchFlushed(linkId, batchId);
    return true;
  } finally {
    await releaseFlushClaim(linkId, batchId, claim);
  }
}

export async function trackLinkUploadNotify(input: {
  enableNotification: boolean | null | undefined;
  linkId: string;
  organizationId: string;
  batchId: string;
  documentId: string;
  documentName: string;
  viewerEmail?: string | null | undefined;
  viewerName?: string | null | undefined;
  viewerId?: string | null | undefined;
  operation?: UploadBatchOperation | undefined;
  requestTitle?: string | null | undefined;
}): Promise<void> {
  if (
    !linkNotificationEnabled(input.enableNotification) ||
    !(await featureAllowed(input.organizationId, "linkNotify"))
  ) {
    return;
  }

  await trackUploadBatch({
    linkId: input.linkId,
    organizationId: input.organizationId,
    batchId: input.batchId,
    documentId: input.documentId,
    documentName: input.documentName,
    viewerEmail: input.viewerEmail,
    viewerName: input.viewerName,
    viewerId: input.viewerId,
    operation: input.operation,
    requestTitle: input.requestTitle,
  });

  scheduleUploadFlush(input.linkId, input.batchId);
}

function scheduleUploadFlush(linkId: string, batchId: string): void {
  // Registered with waitUntil: a bare timer dies when the serverless
  // instance freezes after the response, losing delete-path batches
  // (which have no client force-flush) until an unrelated later upload.
  waitUntil(
    (async () => {
      await new Promise((resolve) =>
        setTimeout(resolve, UPLOAD_BATCH_IDLE_MS + 500),
      );
      try {
        await flushUploadBatch(linkId, batchId);
      } catch {
        // Best-effort idle flush; the sweep and force-flush still apply.
      }
    })(),
  );
}
