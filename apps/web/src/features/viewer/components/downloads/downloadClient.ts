"use client";

import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import { sourceMessageText, type MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { valueToText } from "@/lib/utils/text/format";

import type { DownloadJob } from "./types";

const TOO_MANY_REQUESTS_MESSAGE = msg`Too many requests - please slow down and try again in a minute.`;

const waitMessage = (secs: number) =>
  msg`Too many requests - please wait ${secs}s and try again.`;

/** Callers without a translator (outside the viewer tree) get the source message. */
function renderRateLimitMessage(
  descriptor: MessageDescriptor,
  translate: MsgTr | undefined,
  values?: Record<string, unknown>,
): string {
  return translate
    ? translate(descriptor, values)
    : sourceMessageText(descriptor, values);
}

export async function readDownloadError(
  res: Response,
  fallback: string,
  translate?: MsgTr | undefined,
): Promise<string> {
  if (res.status === 429) {
    const retryAfter = res.headers.get("retry-after");
    const secs = retryAfter ? Number.parseInt(retryAfter, 10) : NaN;
    if (Number.isFinite(secs) && secs > 0) {
      return renderRateLimitMessage(waitMessage(secs), translate, { secs });
    }
    return renderRateLimitMessage(TOO_MANY_REQUESTS_MESSAGE, translate);
  }
  const raw = await res.text().catch(() => "");
  try {
    const data = raw ? (JSON.parse(raw) as unknown) : {};
    const d = data as {
      error?: { message?: unknown } | undefined;
      message?: unknown;
    };
    const msgText =
      valueToText(d.error?.message) || valueToText(d.message) || fallback;
    if (/rate.?limit|too many/i.test(msgText)) {
      return renderRateLimitMessage(TOO_MANY_REQUESTS_MESSAGE, translate);
    }
    return msgText;
  } catch {
    return raw.slice(0, 200) || fallback;
  }
}

/** Per-job v1 path. Personal artifacts carry the space flag that exempts
 *  them from the library permission at the route. */
export function downloadJobPath(
  item: Pick<DownloadJob, "id" | "isPersonal">,
  action?: string,
): string {
  const path = `/api/internal/downloads/${item.id}${action ? `/${action}` : ""}`;
  return item.isPersonal ? `${path}?space=personal` : path;
}

/** Row status from a v1 download mutation envelope; null when unreadable. */
export async function readDownloadStatus(
  res: Response,
): Promise<string | null> {
  const body: unknown = await res.json().catch(() => null);
  const data =
    typeof body === "object" && body !== null && "data" in body
      ? body.data
      : undefined;
  const download =
    typeof data === "object" && data !== null && "download" in data
      ? data.download
      : undefined;
  const status =
    typeof download === "object" && download !== null && "status" in download
      ? download.status
      : undefined;
  return typeof status === "string" ? status : null;
}

/** Page size for the dashboard downloads listing; the v1 API max is 100. */
export const DOWNLOAD_PAGE_SIZE = 50;

export type DownloadListScope = {
  /** Personal rows are the caller's own; org rows need library access. */
  space?: "org" | "personal" | undefined;
  dataroomId?: string | null | undefined;
};

export function downloadListPath(
  scope: DownloadListScope,
  cursor?: string | null,
): string {
  const params = new URLSearchParams({ limit: String(DOWNLOAD_PAGE_SIZE) });
  if (scope.dataroomId) params.set("dataroomId", scope.dataroomId);
  else if (scope.space) params.set("space", scope.space);
  if (cursor) params.set("cursor", cursor);
  return `/api/internal/downloads?${params.toString()}`;
}

/** Forward cursor of one v1 page; null on the last page. */
export function nextDownloadCursor(
  pagination: { nextCursor?: string | null | undefined } | null | undefined,
): string | null {
  return pagination?.nextCursor ?? null;
}

const STATUS_LABELS = {
  QUEUED: msg`Queued`,
  RUNNING: msg`Preparing`,
  CANCELLING: msg`Cancelling`,
  COMPLETED: msg`Ready`,
  FAILED: msg`Failed`,
  CANCELLED: msg`Cancelled`,
  EXPIRED: msg`Expired`,
  REVOKED: msg`Revoked`,
} as const satisfies Record<DownloadJob["status"], ReturnType<typeof msg>>;

export function downloadStatusLabel(
  status: DownloadJob["status"],
  translate: MsgTr,
): string {
  return translate(STATUS_LABELS[status]);
}

const NO_CHANGE = {
  EXPIRED: msg`No change - the export has already expired.`,
  REVOKED: msg`No change - the export was already revoked.`,
  CANCELLED: msg`No change - the export was already cancelled.`,
  FAILED: msg`No change - the export already failed.`,
  other: msg`No change - the export is already finished.`,
} as const;

/** What a cancel/revoke response actually did: the action only "succeeded"
 *  when the returned row reached the requested state. */
export function downloadActionOutcome(args: {
  action: "cancel" | "revoke";
  status: string | null;
  translate: MsgTr;
}): { tone: "success" | "info"; message: string } {
  const settled = args.action === "cancel" ? "CANCELLED" : "REVOKED";
  if (args.status === settled || args.status === null) {
    return {
      tone: "success",
      message: args.translate(
        args.action === "cancel" ? msg`Export cancelled` : msg`Export revoked`,
      ),
    };
  }
  const descriptor =
    args.status in NO_CHANGE
      ? NO_CHANGE[args.status as keyof typeof NO_CHANGE]
      : NO_CHANGE.other;
  return { tone: "info", message: args.translate(descriptor) };
}

function triggerUrlDownload(url: string, filename: string): void {
  const a = document.createElement("a");
  a.href = url;
  a.rel = "noopener noreferrer";
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function mintAndTriggerDownload(args: {
  mint: () => Promise<{ url: string; fileName?: string | null | undefined }>;
  fallbackName?: string | undefined;
}): Promise<void> {
  const data = await args.mint();
  triggerUrlDownload(
    data.url,
    data.fileName ?? args.fallbackName ?? "download.zip",
  );
}
