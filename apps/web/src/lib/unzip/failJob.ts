import "server-only";

import { markVersionFailed } from "@/features/documents/server/versions/queueVersionProcessing";

import { errorMessage, UnzipRejectedError } from "./rejection";
import type { UnzipJobState } from "./types";

/** Business rejections end the run; infra errors rethrow for retry. */
export async function failJob(args: {
  patchState: (patch: Partial<UnzipJobState>) => Promise<boolean>;
  versionId: string;
  claimedAttempt: number;
  error: unknown;
}): Promise<{ status: "FAILED"; rejected: true }> {
  const message = errorMessage(args.error);
  await args.patchState({
    status: "FAILED",
    error: message,
    completedAt: new Date().toISOString(),
  });
  await markVersionFailed(args.versionId, message, args.claimedAttempt);
  if (args.error instanceof UnzipRejectedError) {
    return { status: "FAILED", rejected: true };
  }
  throw args.error;
}
