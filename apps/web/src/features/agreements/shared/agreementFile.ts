import { msg } from "@lingui/core/macro";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { getMimeFromExtension, normalizeMime } from "@/lib/constants/fileTypes";
import { getFileExtension } from "@/lib/utils/file/fileHelpers";

export const AGREEMENT_FILE_EXTENSIONS = [
  "pdf",
  "doc",
  "docx",
  "ppt",
  "pptx",
] as const;

export const AGREEMENT_FILE_TYPE_ERROR_MESSAGE = msg`Agreements must be PDF, DOC, DOCX, PPT, or PPTX files.`;

const AGREEMENT_EXTENSION_SET = new Set<string>(AGREEMENT_FILE_EXTENSIONS);
const AGREEMENT_MIME_TYPES = new Set(
  AGREEMENT_FILE_EXTENSIONS.map((extension) =>
    normalizeMime(getMimeFromExtension(extension)),
  ),
);

export function isSupportedAgreementFile(input: {
  type?: string | null | undefined;
  contentType?: string | null | undefined;
  fileName?: string | null | undefined;
}): boolean {
  const mime = normalizeMime(input.contentType);
  const extension = getFileExtension(input.fileName ?? "");
  const extensionMime = extension
    ? normalizeMime(getMimeFromExtension(extension))
    : "";

  if (mime && mime !== "application/octet-stream") {
    if (!AGREEMENT_MIME_TYPES.has(mime)) return false;
    return !extensionMime || extensionMime === mime;
  }
  if (extension) return AGREEMENT_EXTENSION_SET.has(extension);
  return (
    input.type === "pdf" || input.type === "docs" || input.type === "slides"
  );
}

export type AgreementPageReadinessVersion = {
  hasPages: boolean;
  pageCount: number | null;
  processingStatus?: string | null | undefined;
  processingError?: string | null | undefined;
};

export type AgreementPageReadiness =
  | { ready: true }
  | {
      ready: false;
      reason: "missing" | "failed" | "empty" | "processing";
      processingError: string | null;
    };

/** One readiness rule for attach, viewer gate and accept: a version is
 * readable only when it has pages. A FAILED job or a COMPLETED job without
 * pages is terminal - reporting it as "processing" would wait forever. */
export function agreementPageReadiness(
  version: AgreementPageReadinessVersion | null | undefined,
): AgreementPageReadiness {
  if (!version) {
    return { ready: false, reason: "missing", processingError: null };
  }
  const processingError = version.processingError?.trim() || null;
  if (version.processingStatus === "FAILED") {
    return { ready: false, reason: "failed", processingError };
  }
  if (version.processingStatus === "COMPLETED") {
    return !version.hasPages || version.pageCount === 0
      ? { ready: false, reason: "empty", processingError }
      : { ready: true };
  }
  if (!version.hasPages || version.pageCount === 0) {
    return { ready: false, reason: "processing", processingError };
  }
  return { ready: true };
}

export function agreementPageReadinessError(
  version: AgreementPageReadinessVersion | null | undefined,
  translate: MsgTr,
): string | null {
  const readiness = agreementPageReadiness(version);
  if (readiness.ready) return null;
  switch (readiness.reason) {
    case "missing":
      return translate(msg`Agreement has no primary document version.`);
    case "failed":
      return translate(
        msg`Agreement processing failed. Upload the agreement again.`,
      );
    case "empty":
      return translate(
        msg`Agreement has no viewable pages. Upload a different file.`,
      );
    case "processing":
      return translate(
        msg`Agreement pages are still processing. Try again when processing finishes.`,
      );
  }
}
