import {
  getMimeFromExtension,
  isScriptableMime,
  normalizeMime,
} from "@/lib/constants/fileTypes";
import { getFileExtension } from "@/lib/utils/file/fileHelpers";
import {
  detectImageType,
  MIME_BY_IMAGE_TYPE,
} from "@/lib/utils/file/imageSniff";

const DEFAULT_MIME = "application/octet-stream";

/** Declared MIME is untrusted: scriptable types need proof from bytes/extension; images verified by magic. */
export function resolveUploadContentType(args: {
  declaredType: string | null | undefined;
  fileName: string | null | undefined;
  bytes?: Uint8Array | null | undefined;
}): string {
  const declared = normalizeMime(args.declaredType);
  const bytes = args.bytes ?? null;
  const ext = getFileExtension(args.fileName ?? "");

  // Images: trust the magic bytes, else the extension - never the claim alone.
  if (declared && declared.startsWith("image/")) {
    const detected = bytes ? detectImageType(bytes) : null;
    if (detected) {
      return MIME_BY_IMAGE_TYPE[detected];
    }
    // Unverifiable (e.g. no bytes on the TUS path): don't trust the image/ MIME.
    if (ext) {
      const fromExt = getMimeFromExtension(ext);
      if (fromExt && fromExt.startsWith("image/")) return fromExt;
    }
    return DEFAULT_MIME;
  }

  // No generic-text sniffing, so a scriptable MIME needs a matching extension.
  if (declared && isScriptableMime(declared)) {
    const fromExt = ext ? getMimeFromExtension(ext) : null;
    if (fromExt && normalizeMime(fromExt) === declared) {
      return declared;
    }
    return DEFAULT_MIME;
  }

  if (declared && declared !== DEFAULT_MIME) return declared;
  if (ext) {
    const fromExt = getMimeFromExtension(ext);
    if (fromExt) return fromExt;
  }
  return DEFAULT_MIME;
}
