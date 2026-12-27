import "server-only";

import type { BulkDownloadArchiveStatus } from "@hvelv/db/enums";

import { ApiError } from "@/lib/api/errors";

const queuedZipMsgs = {
  teamMember:
    "preparing your export. Track progress in Downloads - we’ll email a reminder when it’s ready.",
  linkViewer:
    "preparing your export. Open Downloads in this link when it’s ready - we’ll email a reminder too.",
};

const queuedZipMsgsNoEmail = {
  teamMember: "preparing your export. Track progress in Downloads.",
  linkViewer:
    "preparing your export. Open Downloads in this link when it’s ready.",
} satisfies Record<QueuedZipKind, string>;

export type QueuedZipKind = keyof typeof queuedZipMsgs;

function queuedZipBody(
  fileName: string,
  variant: QueuedZipKind,
  opts?: { emailOptIn?: boolean | undefined },
): { queued: true; fileName: string; message: string } {
  const message =
    opts?.emailOptIn === false
      ? queuedZipMsgsNoEmail[variant]
      : queuedZipMsgs[variant];
  return {
    queued: true,
    fileName,
    message,
  };
}

export type QueuedJobBody = {
  queued: true;
  fileName: string;
  message: string;
  jobId: string;
  reused: boolean;
  /** State of the job a reused request landed on; QUEUED for a new job. */
  status: BulkDownloadArchiveStatus;
};

export function queuedJobBody(
  fileName: string,
  variant: QueuedZipKind,
  jobId: string,
  opts?: {
    emailOptIn?: boolean | undefined;
    reused?: boolean | undefined;
    status?: BulkDownloadArchiveStatus | undefined;
  },
): QueuedJobBody {
  return {
    ...queuedZipBody(fileName, variant, opts),
    jobId,
    reused: opts?.reused === true,
    status: opts?.status ?? "QUEUED",
  };
}

export function memberZipEmail(
  accountEmail: string | null | undefined,
): string {
  const t = typeof accountEmail === "string" ? accountEmail.trim() : "";
  if (!t) {
    throw new ApiError({
      code: "bad_request",
      message:
        "Your account needs an email address so we can send your download reminder.",
    });
  }
  return t.toLowerCase();
}
