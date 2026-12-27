"use client";

import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { toast } from "sonner";

import { readDownloadError } from "@/features/viewer/components/downloads/downloadClient";

import {
  queuedExportMessage,
  queuedExportState,
} from "./misc/exportQueueState";

export type QueuedExport = {
  jobId: string;
  fileName: string;
  reused: boolean;
  status: string | null;
};

export async function queueExportJob(args: {
  endpoint: string;
  body: Record<string, unknown>;
  surface: "team" | "viewer";
  translate: (descriptor: MessageDescriptor) => string;
}): Promise<QueuedExport> {
  const { translate } = args;
  let payload: QueuedExport;
  try {
    const res = await fetch(args.endpoint, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(args.body),
    });
    if (!res.ok)
      throw new Error(
        await readDownloadError(
          res,
          translate(msg`Failed to start export`),
          translate,
        ),
      );
    const rawBody: unknown = await res.json();
    const data = rawBody as {
      queued?: unknown;
      jobId?: unknown;
      fileName?: unknown;
      reused?: unknown;
      status?: unknown;
    };
    if (data.queued !== true || typeof data.jobId !== "string") {
      throw new Error(
        translate(msg`Unexpected response from download endpoint`),
      );
    }
    payload = {
      jobId: data.jobId,
      fileName:
        typeof data.fileName === "string" ? data.fileName : "download.zip",
      reused: data.reused === true,
      status: typeof data.status === "string" ? data.status : null,
    };
  } catch (err) {
    toast.error(
      err instanceof Error
        ? err.message
        : translate(msg`Failed to start export`),
    );
    throw err;
  }

  toast.success(queuedExportMessage(queuedExportState(payload), translate), {
    description: payload.fileName,
    action: {
      label: translate(msg`View`),
      onClick: () => openProgressSurface(args.surface, payload.jobId),
    },
  });
  openProgressSurface(args.surface, payload.jobId);
  return payload;
}

function openProgressSurface(surface: "team" | "viewer", jobId: string) {
  // Only the owning surface refreshes - cross-surface refreshes doubled
  // every poll-triggered fetch for no reason.
  if (surface === "team") {
    window.dispatchEvent(
      new CustomEvent("team-downloads:open", { detail: { jobId } }),
    );
    window.dispatchEvent(
      new CustomEvent("team-downloads:refresh", { detail: { jobId } }),
    );
  } else {
    window.dispatchEvent(
      new CustomEvent("viewer-downloads:open", { detail: { jobId } }),
    );
    window.dispatchEvent(
      new CustomEvent("viewer-downloads:refresh", { detail: { jobId } }),
    );
  }
}
