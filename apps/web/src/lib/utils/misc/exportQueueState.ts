import { msg } from "@lingui/core/macro";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

/** What a queued-export response means for the toast: a fresh job, a live
 *  reused one, or a reused job that is already completed. */
export type QueuedExportState = "started" | "preparing" | "ready";

export function queuedExportState(
  result: { reused?: unknown; status?: unknown } | null | undefined,
): QueuedExportState {
  if (result?.reused !== true) return "started";
  return result.status === "COMPLETED" ? "ready" : "preparing";
}

const QUEUED_EXPORT_MESSAGES = {
  started: msg`Export started - track progress in Downloads.`,
  preparing: msg`Export already preparing - opened Downloads.`,
  ready: msg`Export ready - opened Downloads.`,
} as const;

export function queuedExportMessage(
  state: QueuedExportState,
  translate: MsgTr,
): string {
  return translate(QUEUED_EXPORT_MESSAGES[state]);
}
