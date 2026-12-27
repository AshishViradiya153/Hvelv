import "server-only";

import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

import { ApiError } from "@/lib/api/errors";

const PNG_CONTENT_TYPE = "image/png";
const DEFAULT_MAX_ENTRIES = 5000;
const MAX_UNCOMPRESSED_BYTES = 100 * 1024 * 1024;

export type OoxmlParts = Record<string, Uint8Array>;

export function openOoxmlPackage(
  packageBuffer: Buffer,
  limits: { maxEntries?: number; maxUncompressedBytes?: number } = {},
): OoxmlParts {
  const maxEntries = limits.maxEntries ?? DEFAULT_MAX_ENTRIES;
  const maxUncompressedBytes =
    limits.maxUncompressedBytes ?? MAX_UNCOMPRESSED_BYTES;
  let entries = 0;
  let uncompressedBytes = 0;
  return unzipSync(new Uint8Array(packageBuffer), {
    filter: (file) => {
      entries += 1;
      uncompressedBytes += file.originalSize;
      if (entries > maxEntries || uncompressedBytes > maxUncompressedBytes) {
        throw new ApiError({
          code: "payload_too_large",
          message: "The Office document expands beyond the watermarking limit.",
        });
      }
      return true;
    },
  });
}

export function closeOoxmlPackage(parts: OoxmlParts): Buffer {
  return Buffer.from(
    zipSync(parts, {
      level: 6,
    }),
  );
}

/** UTF-8 text of a part; undefined only if absent (empty part → ""). */
export function readText(parts: OoxmlParts, path: string): string | undefined {
  const bytes = parts[path];
  return bytes === undefined ? undefined : strFromU8(bytes);
}

export function writeText(
  parts: OoxmlParts,
  path: string,
  content: string,
): void {
  parts[path] = strToU8(content);
}

export function writeBytes(
  parts: OoxmlParts,
  path: string,
  bytes: Uint8Array,
): void {
  parts[path] = bytes;
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Rewrite `<tag .../>` as `<tag ...></tag>` so block parsers see one shape. */
export function expandSelfClosingElement(xml: string, tagName: string): string {
  const selfClosing = new RegExp(`<${tagName}\\b([^>]*?)\\/>`, "g");
  return xml.replace(selfClosing, (_match, attrs: string) =>
    attrs.trim()
      ? `<${tagName} ${attrs.trim()}></${tagName}>`
      : `<${tagName}></${tagName}>`,
  );
}

/** OPC relationship part for a part: `word/header1.xml` →
 *  `word/_rels/header1.xml.rels` (the `_rels` folder sits beside the part,
 *  whatever subfolder it lives in). */
export function partRelsPath(partPath: string): string {
  const slash = partPath.lastIndexOf("/");
  const directory = slash === -1 ? "" : partPath.slice(0, slash + 1);
  const fileName = partPath.slice(slash + 1);
  return `${directory}_rels/${fileName}.rels`;
}

/** Relative relationship target between two package parts:
 *  `word/headers/h1.xml` → `word/media/logo.png` is `../media/logo.png`. */
export function relativePartTarget(
  fromPartPath: string,
  toPartPath: string,
): string {
  const fromDirectory = fromPartPath.split("/").slice(0, -1);
  const toSegments = toPartPath.split("/");
  let common = 0;
  while (
    common < fromDirectory.length &&
    fromDirectory[common] === toSegments[common]
  ) {
    common += 1;
  }
  return [
    ...Array<string>(fromDirectory.length - common).fill(".."),
    ...toSegments.slice(common),
  ].join("/");
}

export function ensurePngContentType(parts: OoxmlParts): void {
  const xml = readText(parts, "[Content_Types].xml");
  if (xml === undefined || /Default\s+Extension="png"/.test(xml)) return;
  writeText(
    parts,
    "[Content_Types].xml",
    xml.replace(
      /<\/Types>/,
      `<Default Extension="png" ContentType="${PNG_CONTENT_TYPE}"/></Types>`,
    ),
  );
}
