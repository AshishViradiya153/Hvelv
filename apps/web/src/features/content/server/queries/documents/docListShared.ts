import "server-only";

import { isPageConvertibleType } from "@/lib/constants/fileTypes";
import { MAX_PROCESSING_ATTEMPTS } from "@/lib/constants/processing";

export type DocProcessing = {
  versionId: string | null;
  shouldShow: boolean;
  failed: boolean;
  /** FAILED at the attempt cap: retrying would fail identically. */
  failedTerminal: boolean;
};

type VersionSlice = {
  id: string;
  processingStatus: string;
  processingAttempts: number;
  hasPages: boolean;
};

export function docProcessing(input: {
  type: string | null;
  contentType: string | null;
  versions: VersionSlice[] | null | undefined;
}): DocProcessing {
  const primary = input.versions?.[0] ?? null;
  const isVideo =
    input.type === "video" || input.contentType?.startsWith("video/");
  const isAudio =
    input.type === "audio" || input.contentType?.startsWith("audio/");
  const isPageConvertible = isPageConvertibleType(input.contentType || "");

  const shouldShow =
    Boolean(primary?.id) &&
    Boolean(input.contentType) &&
    primary?.processingStatus !== "FAILED" &&
    primary?.processingStatus !== "COMPLETED" &&
    ((isPageConvertible && !primary?.hasPages) || isVideo || isAudio);

  return {
    versionId: primary?.id ?? null,
    shouldShow: Boolean(shouldShow),
    failed: primary?.processingStatus === "FAILED",
    failedTerminal:
      primary?.processingStatus === "FAILED" &&
      primary.processingAttempts >= MAX_PROCESSING_ATTEMPTS,
  };
}
