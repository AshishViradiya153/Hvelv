import "server-only";

import { getMimeFromExtension, normalizeMime } from "@/lib/constants/fileTypes";
import { getFileExtension } from "@/lib/utils/file/fileHelpers";
import {
  detectImageType,
  MIME_BY_IMAGE_TYPE,
  startsWith,
} from "@/lib/utils/file/imageSniff";

export type ProbeResult = { ok: true } | { ok: false; reason: string };

const OLE_MAGIC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const ZIP_MAGIC_VARIANTS = [
  [0x50, 0x4b, 0x03, 0x04],
  [0x50, 0x4b, 0x05, 0x06],
  [0x50, 0x4b, 0x07, 0x08],
];
const SEVEN_Z_MAGIC = [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c];
const RAR_MAGIC = [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07];
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46]; // %PDF
const DWG_MAGIC = [0x41, 0x43, 0x31, 0x30]; // AC10
const OGG_MAGIC = [0x4f, 0x67, 0x67, 0x53]; // OggS
const EBML_MAGIC = [0x1a, 0x45, 0xdf, 0xa3];
const WAVE_ID = [0x57, 0x41, 0x56, 0x45]; // WAVE at offset 8 of RIFF
const SQLITE_MAGIC = [
  0x53, 0x51, 0x4c, 0x69, 0x74, 0x65, 0x20, 0x66, 0x6f, 0x72, 0x6d, 0x61, 0x74,
  0x20, 0x33, 0x00,
];
const ISO_BMFF_FTYP = [0x66, 0x74, 0x79, 0x70]; // "ftyp" at offset 4

const OLE_CLASSES = new Set([
  "application/vnd.ms-excel",
  "application/vnd.ms-powerpoint",
  "application/msword",
  "application/vnd.ms-outlook",
]);
const ZIP_CLASSES = new Set([
  "application/zip",
  "application/x-zip-compressed",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.template",
  "application/vnd.oasis.opendocument.text",
  "application/vnd.oasis.opendocument.spreadsheet",
  "application/vnd.oasis.opendocument.presentation",
  "application/epub+zip",
  "application/java-archive",
]);
const ISO_BMFF = new Set([
  "video/mp4",
  "video/quicktime",
  "video/x-matroska", // falls back to EBML check below
  "video/webm",
  "audio/mp4",
  "audio/m4a",
  "audio/x-m4a",
  "audio/webm",
]);
const PDF_MIMES = new Set(["application/pdf"]);
const DWG_MIMES = new Set(["application/vnd.dwg", "image/vnd.dwg"]);
const IMAGE_PREFIX = "image/";

/** Declared MIME aliases normalized to the canonical detected-type MIME. */
const IMAGE_ALIASES: Record<string, string> = {
  "image/jpg": "image/jpeg",
  "image/pjpeg": "image/jpeg",
  "image/x-ms-bmp": "image/bmp",
  "image/x-tiff": "image/tiff",
  "image/tif": "image/tiff",
  // DNG is TIFF-based; magic bytes are identical.
  "image/x-adobe-dng": "image/tiff",
  "image/vnd.microsoft.icon": "image/x-icon",
  "image/ico": "image/x-icon",
  "image/eps": "image/x-eps",
  "image/x-photoshop": "image/vnd.adobe.photoshop",
};

function hasZip(bytes: Uint8Array): boolean {
  return ZIP_MAGIC_VARIANTS.some((magic) => startsWith(bytes, magic));
}

const ELF_MAGIC = [0x7f, 0x45, 0x4c, 0x46];
const MACHO_MAGICS = [
  [0xfe, 0xed, 0xfa, 0xce],
  [0xce, 0xfa, 0xed, 0xfe],
  [0xfe, 0xed, 0xfa, 0xcf],
  [0xcf, 0xfa, 0xed, 0xfe],
  // Fat binary; also the Java class magic — class files are blocked by
  // extension upstream, and a disguised class is still an executable payload.
  [0xca, 0xfe, 0xba, 0xbe],
];

/** Executable signatures at offset 0 reject any declared type (a renamed binary slips denylists).
 * PE also needs a valid `PE\0\0` at e_lfanew, so plain "MZ…" text passes. */
function hasExecutableSignature(bytes: Uint8Array): boolean {
  if (startsWith(bytes, ELF_MAGIC)) return true;
  if (MACHO_MAGICS.some((magic) => startsWith(bytes, magic))) return true;
  if (bytes.length >= 64 && bytes[0] === 0x4d && bytes[1] === 0x5a) {
    const byteAt = (index: number): number => bytes[index] ?? -1;
    const peOffset =
      byteAt(0x3c) |
      (byteAt(0x3d) << 8) |
      (byteAt(0x3e) << 16) |
      (byteAt(0x3f) << 24);
    return (
      peOffset > 0 &&
      peOffset + 4 <= bytes.length &&
      byteAt(peOffset) === 0x50 &&
      byteAt(peOffset + 1) === 0x45 &&
      byteAt(peOffset + 2) === 0 &&
      byteAt(peOffset + 3) === 0
    );
  }
  return false;
}

/** Byte-signature consistency gate; no AV. Mismatch rejects, everything else passes. */
export function probeBytes(args: {
  bytes: Uint8Array;
  declaredType: string | null | undefined;
  fileName: string | null | undefined;
}): ProbeResult {
  const bytes = args.bytes;
  if (bytes.length === 0) {
    return { ok: false, reason: "empty_file" };
  }
  if (hasExecutableSignature(bytes)) {
    return { ok: false, reason: "executable_signature" };
  }
  const declared = normalizeMime(args.declaredType ?? "");
  // getFileExtension already returns a bare, lowercase extension.
  const ext = getFileExtension(args.fileName ?? "") ?? "";
  const byExt = ext ? normalizeMime(getMimeFromExtension(ext) ?? "") : "";
  // Verify every signature-checked candidate (declared and by-extension):
  // a checked family claimed by either must match the bytes, even when
  // the other candidate wins resolution (text/plain + evil.png).
  const GENERIC_DECLARED = new Set([
    "",
    "application/octet-stream",
    "binary/octet-stream",
  ]);
  const candidates = [
    ...new Set(
      [GENERIC_DECLARED.has(declared) ? null : declared, byExt].filter(
        (c): c is string => Boolean(c),
      ),
    ),
  ];
  for (const candidate of candidates) {
    const checked = checkCandidateType(bytes, candidate);
    if (checked && !checked.ok) return checked;
  }
  return { ok: true };
}

/** Signature check for one candidate type; null when the family is unchecked. */
function checkCandidateType(
  bytes: Uint8Array,
  effective: string,
): ProbeResult | null {
  if (effective.startsWith(IMAGE_PREFIX)) {
    if (effective === "image/svg+xml") {
      // No payload scanner on this path and inline SVG can carry script.
      return { ok: false, reason: "svg_unsupported" };
    }
    const canon = IMAGE_ALIASES[effective] ?? effective;
    const detected = detectImageType(bytes);
    if (!detected || MIME_BY_IMAGE_TYPE[detected] !== canon) {
      return { ok: false, reason: `image_signature_mismatch:${effective}` };
    }
    return { ok: true };
  }

  if (PDF_MIMES.has(effective)) {
    if (!startsWith(bytes, PDF_MAGIC)) {
      return { ok: false, reason: "pdf_signature_mismatch" };
    }
    return { ok: true };
  }

  if (OLE_CLASSES.has(effective)) {
    if (!startsWith(bytes, OLE_MAGIC)) {
      return { ok: false, reason: `ole_signature_mismatch:${effective}` };
    }
    return { ok: true };
  }

  if (ZIP_CLASSES.has(effective)) {
    if (!hasZip(bytes)) {
      return { ok: false, reason: `zip_signature_mismatch:${effective}` };
    }
    return { ok: true };
  }

  if (effective === "application/rtf" || effective === "text/rtf") {
    const sample = new TextDecoder("latin1").decode(bytes.subarray(0, 16));
    if (!sample.startsWith("{\\rtf")) {
      return { ok: false, reason: "rtf_signature_mismatch" };
    }
    return { ok: true };
  }

  if (ISO_BMFF.has(effective)) {
    if (
      effective === "video/webm" ||
      effective === "audio/webm" ||
      effective === "video/x-matroska"
    ) {
      if (!startsWith(bytes, EBML_MAGIC)) {
        return { ok: false, reason: "ebml_signature_mismatch" };
      }
      return { ok: true };
    }
    if (!startsWith(bytes, ISO_BMFF_FTYP, 4)) {
      return { ok: false, reason: `ftyp_signature_mismatch:${effective}` };
    }
    return { ok: true };
  }

  if (effective === "audio/ogg")
    return startsWith(bytes, OGG_MAGIC)
      ? { ok: true }
      : { ok: false, reason: "ogg_signature_mismatch" };

  if (
    effective === "audio/wav" ||
    effective === "audio/x-wav" ||
    effective === "audio/wave"
  ) {
    if (
      !startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) ||
      !startsWith(bytes, WAVE_ID, 8)
    ) {
      return { ok: false, reason: "wav_signature_mismatch" };
    }
    return { ok: true };
  }

  if (DWG_MIMES.has(effective)) {
    return startsWith(bytes, DWG_MAGIC)
      ? { ok: true }
      : { ok: false, reason: "dwg_signature_mismatch" };
  }

  if (
    effective === "application/sqlite3" ||
    effective === "application/x-sqlite3"
  ) {
    return startsWith(bytes, SQLITE_MAGIC)
      ? { ok: true }
      : { ok: false, reason: "sqlite_signature_mismatch" };
  }

  if (effective === "application/x-tar") {
    // POSIX tar stores NUL at 262; GNU tar stores a space.
    return bytes.length > 262 &&
      bytes[257] === 0x75 &&
      bytes[258] === 0x73 &&
      bytes[259] === 0x74 &&
      bytes[260] === 0x61 &&
      bytes[261] === 0x72 &&
      (bytes[262] === 0x00 || bytes[262] === 0x20)
      ? { ok: true }
      : { ok: false, reason: "tar_signature_mismatch" };
  }

  if (effective === "application/x-7z-compressed") {
    return startsWith(bytes, SEVEN_Z_MAGIC)
      ? { ok: true }
      : { ok: false, reason: "7z_signature_mismatch" };
  }

  if (
    effective === "application/x-rar-compressed" ||
    effective === "application/vnd.rar"
  ) {
    return startsWith(bytes, RAR_MAGIC)
      ? { ok: true }
      : { ok: false, reason: "rar_signature_mismatch" };
  }

  if (effective.endsWith("+zip")) {
    return hasZip(bytes)
      ? { ok: true }
      : { ok: false, reason: "zip_signature_mismatch" };
  }

  // No AV on this path and macros hide post-8KiB: unmapped types and OOXML
  // pass; the plan extension allowlist is the gate.
  return null;
}
