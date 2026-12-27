import { nanoid } from "nanoid";

import { analyticsProofFor } from "@/lib/tracking/analyticsProofStore";
import type { ReliablePageViewEvent } from "@/lib/tracking/safePageViewTracker";
import { sendBeaconJson } from "@/lib/tracking/sendBeaconJson";
import type { JsonObject } from "@/lib/types/jsonValue";

const PAGE_VIEW_URL = "/api/analytics/record-page-view";

interface TrackingOptions {
  retryAttempts?: number | undefined;
  retryDelay?: number | undefined;
}

const QUEUE_KEY = "hvelv:page-view-queue:v1";
const QUEUE_MAX = 200;
/** Bounds queued-event retention at the 12h proof TTL (ANALYTICS_PROOF_TTL_SEC). */
const QUEUE_MAX_AGE_MS = 12 * 60 * 60 * 1000;

function isFreshQueueItem(item: JsonObject, nowMs: number): boolean {
  const time = item["time"];
  const at =
    typeof time === "number"
      ? time
      : typeof time === "string"
        ? Date.parse(time)
        : Number.NaN;
  return !Number.isNaN(at) && nowMs - at <= QUEUE_MAX_AGE_MS;
}

function readQueue(): JsonObject[] {
  // localStorage (not sessionStorage) so events survive tab close and
  // replay on the next viewer visit; age pruning bounds staleness.
  if (typeof localStorage === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    const nowMs = Date.now();
    const objects = parsed.filter(
      (item): item is JsonObject =>
        item !== null && typeof item === "object" && !Array.isArray(item),
    );
    return objects.filter((item) => isFreshQueueItem(item, nowMs));
  } catch {
    return [];
  }
}

function writeQueue(queue: JsonObject[]): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue.slice(-QUEUE_MAX)));
  } catch {
    // Quota/private mode: best effort, never break tracking.
  }
}

/** Persist an event whose retries were exhausted; the same eventId dedupes. */
function enqueuePageView(payload: JsonObject): void {
  const queue = readQueue();
  // A failed flush can be attempted more than once; the eventId is the
  // identity used by the server's ReplacingMergeTree.
  if (queue.some((item) => item["eventId"] === payload["eventId"])) return;
  queue.push(payload);
  writeQueue(queue);
}

let flushing: Promise<void> | null = null;

const FLUSH_REQUEST_TIMEOUT_MS = 8_000;

/** Replay with response checks: drop acknowledged/permanent failures, keep network/5xx. */
export function flushPageViewQueue(): Promise<void> {
  flushing ??= (async () => {
    const queue = readQueue();
    if (queue.length === 0) return;

    // Track removals by id instead of rewriting the snapshot, so events
    // enqueued while this flush is in flight are not lost.
    const removed = new Set<string>();
    for (const payload of queue) {
      try {
        const response = await fetch(PAGE_VIEW_URL, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
          keepalive: true,
          signal: AbortSignal.timeout(FLUSH_REQUEST_TIMEOUT_MS),
        });
        if (!response.ok && !isPermanentFailure(response.status)) break;
      } catch {
        break;
      }
      const id = payload["eventId"];
      if (typeof id === "string") removed.add(id);
    }
    if (removed.size > 0) {
      writeQueue(
        readQueue().filter((item) => {
          const id = item["eventId"];
          return typeof id !== "string" || !removed.has(id);
        }),
      );
    }
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

function isPermanentFailure(status: number): boolean {
  return (
    status >= 400 &&
    status < 500 &&
    status !== 401 &&
    status !== 403 &&
    status !== 408 &&
    status !== 425 &&
    status !== 429
  );
}

/** Send queued events with beacons; drop only what the browser accepted. */
export function drainPageViewQueue(
  send: (payload: JsonObject) => boolean = (payload) =>
    sendBeaconJson(PAGE_VIEW_URL, payload),
): number {
  const queue = readQueue();
  if (queue.length === 0) return 0;
  const remaining: JsonObject[] = [];
  let sent = 0;
  for (const payload of queue) {
    if (send(payload)) sent += 1;
    else remaining.push(payload);
  }
  writeQueue(remaining);
  return sent;
}

function buildPageViewPayload(data: ReliablePageViewEvent) {
  return {
    eventId: data.eventId ?? `pv_${nanoid()}`,
    linkId: data.linkId,
    documentId: data.documentId,
    viewId: data.viewId,
    dataroomId: data.dataroomId,
    versionNumber: data.versionNumber,
    time: data.time || Date.now(),
    duration: data.duration,
    pageNumber: data.pageNumber.toString(),
    isPreview: Boolean(data.isPreview),
    proof: analyticsProofFor(data.viewId),
  };
}

function assertTrackingSucceeded(result: {
  success: boolean;
  error?: string | undefined;
}): void {
  if (!result.success) {
    throw new Error(result.error ?? "Failed to record page view");
  }
}

export function sendTrackingBeacon(data: ReliablePageViewEvent): boolean {
  if (data.isPreview) return false;

  const payload = buildPageViewPayload(data);
  const sent = sendBeaconJson(PAGE_VIEW_URL, payload);
  // The browser refused the beacon (quota/unsupported), not the server. Keep
  // the event until a later drain, when a live connection can retry it.
  if (!sent) enqueuePageView(payload as JsonObject);
  return sent;
}

export async function trackPageViewReliably(
  data: ReliablePageViewEvent,
  useBeacon: boolean = false,
  options: TrackingOptions = {},
): Promise<boolean> {
  if (data.isPreview) return true;

  const { retryAttempts = 3, retryDelay = 1000 } = options;
  const payload = buildPageViewPayload(data);

  if (useBeacon) {
    if (sendBeaconJson(PAGE_VIEW_URL, payload)) return true;

    try {
      const { recordPageView } = await import("@/lib/actions/analytics");
      const result = await recordPageView(payload as JsonObject);
      assertTrackingSucceeded(result);
      return true;
    } catch {
      enqueuePageView(payload as JsonObject);
      return false;
    }
  }

  try {
    const { recordPageView } = await import("@/lib/actions/analytics");
    const result = await recordPageView(payload as JsonObject);
    assertTrackingSucceeded(result);
    return true;
  } catch (error) {
    console.error("Failed to track page view:", error);

    if (retryAttempts > 0) {
      for (let attempt = 1; attempt <= retryAttempts; attempt++) {
        try {
          await new Promise((resolve) =>
            setTimeout(resolve, retryDelay * attempt),
          );
          const { recordPageView } = await import("@/lib/actions/analytics");
          const result = await recordPageView(payload as JsonObject);
          assertTrackingSucceeded(result);
          return true;
        } catch (retryError) {
          console.warn(`Retry attempt ${attempt} failed:`, retryError);
        }
      }
    }

    console.error("All tracking strategies failed - queued for retry");
    enqueuePageView(payload as JsonObject);
    return false;
  }
}

export interface LinkClick {
  linkId: string;
  viewId: string | null;
  documentId: string | null;
  dataroomId: string | null;
  pageNumber?: number | string | undefined;
  versionNumber?: number | undefined;
  href: string;
  redirectUrl: string;
  isPreview?: boolean | undefined;
}

export async function trackLinkClickReliably(data: LinkClick): Promise<void> {
  if (data.isPreview) return;

  const payload = {
    eventId: `lc_${nanoid()}`,
    linkId: data.linkId,
    viewId: data.viewId,
    documentId: data.documentId,
    dataroomId: data.dataroomId,
    pageNumber:
      typeof data.pageNumber === "number"
        ? data.pageNumber.toString()
        : data.pageNumber,
    versionNumber: data.versionNumber,
    href: data.href,
    redirectUrl: data.redirectUrl,
    timestamp: new Date().toISOString(),
    isPreview: Boolean(data.isPreview),
    proof: analyticsProofFor(data.viewId),
  };

  try {
    const { recordLinkClick } = await import("@/lib/actions/analytics");
    // Retry transient failures with the SAME payload (stable eventId
    // dedupes server-side); permanent failures are dropped.
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const result = await recordLinkClick(payload);
        if (result.success) return;
        if (!("transient" in result && result.transient)) return;
      } catch (error) {
        console.warn("Failed to track link click:", error);
      }
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
    }
  } catch (error) {
    console.warn("Failed to track link click:", error);
  }
}
