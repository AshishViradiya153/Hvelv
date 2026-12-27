import "server-only";

import { createHash } from "node:crypto";

import type {
  ActorType,
  AuditAction,
  AuditTargetType,
} from "@/features/analytics/shared/audit/auditLogTypes.ts";
import type { AuditMetadata } from "@/features/analytics/shared/audit/auditMeta";

// Pure audit-envelope helpers (deterministic ids, stamping, bounded JSON),
// kept framework-free so the contract is unit-testable; emit/ingest stay thin.

/** Structural minimum of an audit row; satisfied by `RecordAuditLogOptions`. */
export interface AuditStampRow {
  organizationId: string;
  dataroomId?: string | undefined;
  action: AuditAction;
  actor: { id: string; type?: ActorType | undefined };
  targets?: ReadonlyArray<{ type: AuditTargetType; id: string }> | undefined;
  metadata?: AuditMetadata | undefined;
  eventId?: string | undefined;
  operationId?: string | undefined;
  occurredAt?: Date | undefined;
}

/** Idempotency scope: explicit `operationId`, else one placed in metadata. */
export function operationIdOf(row: AuditStampRow): string | undefined {
  if (row.operationId) return row.operationId;
  const meta = row.metadata?.["operationId"];
  return typeof meta === "string" && meta ? meta : undefined;
}

/** Deterministic event id, or null without an operation id; retries re-derive it and pipes dedupe by id. */
export function deriveAuditEventId(
  row: AuditStampRow,
  index: number,
): string | null {
  const operationId = operationIdOf(row);
  if (!operationId) return null;
  const targetId = row.targets?.[0]?.id ?? "";
  const key = [
    operationId,
    row.organizationId,
    row.dataroomId ?? "",
    row.action,
    row.actor.type ?? "USER",
    row.actor.id,
    targetId,
    String(index),
  ].join("\0");
  return `audit_${createHash("sha256").update(key).digest("hex")}`;
}

interface AuditStampContext {
  /** Per-call fallback id (batch id for a single row, `${batch}_${index}` in a batch). */
  fallbackEventId: string;
  /** Captured synchronously by the caller at action time. */
  occurredAt: Date;
}

/** Fill `eventId`/`occurredAt` without overwriting caller-supplied values. */
export function stampAuditRow<T extends AuditStampRow>(
  row: T,
  index: number,
  { fallbackEventId, occurredAt }: AuditStampContext,
): T & { eventId: string; occurredAt: Date } {
  return {
    ...row,
    eventId: row.eventId ?? deriveAuditEventId(row, index) ?? fallbackEventId,
    occurredAt: row.occurredAt ?? occurredAt,
  };
}

/** Same token rule as the API layer: only a plain token may enter logs. */
const REQUEST_ID_TOKEN = /^[A-Za-z0-9._:-]{1,128}$/;

/** Correlation id already on the request; never mints one (that would break cross-row correlation). */
export function requestIdFromHeaders(headers: Headers): string | undefined {
  const own = headers.get("x-request-id")?.trim();
  if (own && REQUEST_ID_TOKEN.test(own)) return own;
  // Platform ids are header data too: apply the same token rule, not just a
  // length check, so a malformed value cannot reach logs or audit metadata.
  const platform = headers.get("x-vercel-id")?.trim();
  return platform && REQUEST_ID_TOKEN.test(platform) ? platform : undefined;
}

/** Content identity of one audit event: retries repeat it, replays do not. */
export interface AuditEventIdentity {
  action: string;
  organizationId: string;
  dataroomId?: string | undefined;
  actorId?: string | undefined;
  viewId?: string | undefined;
  targetIds?: ReadonlyArray<string> | undefined;
}

/** Audit id column cap (see the audit_logs datasource schema). */
const AUDIT_ID_MAX_CHARS = 256;

/** Audit id for a caller event id, namespaced with the event identity so a replay cannot collide. */
export function scopedAuditEventId(
  eventId: string,
  identity: AuditEventIdentity,
): string {
  const key = [
    identity.action,
    identity.organizationId,
    identity.dataroomId ?? "",
    identity.actorId ?? "",
    identity.viewId ?? "",
    ...(identity.targetIds ?? []),
  ].join("\0");
  const digest = createHash("sha256")
    .update(`${eventId}\0${key}`)
    .digest("hex");
  const prefix = eventId.slice(0, AUDIT_ID_MAX_CHARS - digest.length - 1);
  return `${prefix}_${digest}`;
}

/** Ceiling for one JSON payload (256K chars): above ~1,000-doc bulk rows, below runaway. */
const AUDIT_JSON_MAX_CHARS = 256_000;

/** BigInt is a real payload value; stringify it instead of throwing the row away. */
function auditJsonReplacer(_key: string, value: unknown): unknown {
  return typeof value === "bigint" ? value.toString() : value;
}

/** Stringify with a marker object over cap — never mid-string truncation, which corrupts read-side JSON parsing. */
export function boundedJsonStringify(
  value: unknown,
  maxChars: number = AUDIT_JSON_MAX_CHARS,
): { text: string; truncated: boolean } {
  let text: string;
  try {
    // JSON.stringify is typed as string but yields undefined for functions/symbols.
    const json: unknown = JSON.stringify(value, auditJsonReplacer);
    // Functions and symbols stringify to nothing: no payload, like undefined.
    if (typeof json !== "string") return { text: "null", truncated: false };
    text = json;
  } catch {
    // Circular payloads (and anything else JSON rejects) must not throw
    // inside the audit write: report a marker instead of losing the row.
    return {
      text: JSON.stringify({
        auditTruncated: true,
        reason: "unserializable",
      }),
      truncated: true,
    };
  }
  if (text.length <= maxChars) return { text, truncated: false };
  return {
    text: JSON.stringify({
      auditTruncated: true,
      reason: "payload-too-large",
      originalChars: text.length,
    }),
    truncated: true,
  };
}
