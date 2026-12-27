import { getPdfTargetPageNumber } from "./pdfInternalTarget";

export type PdfLinkTarget =
  | { kind: "page"; pageNumber: number }
  | { kind: "external"; url: string }
  | { kind: "handoff"; url: string };

const DEFAULT_BASE_URL = "https://viewer.invalid";
const HAS_SCHEME_RE = /^[a-z][a-z\d+.-]*:/i;

export function resolvePdfLinkTarget(
  href: string,
  baseUrl = DEFAULT_BASE_URL,
): PdfLinkTarget | null {
  const trimmed = href.trim();
  if (!trimmed) return null;

  const pageNumber = getPdfTargetPageNumber(trimmed);
  if (pageNumber) return { kind: "page", pageNumber };

  const isProtocolRelative = trimmed.startsWith("//");
  if (!isProtocolRelative && !HAS_SCHEME_RE.test(trimmed)) return null;

  let url: URL;
  try {
    url = new URL(trimmed, isProtocolRelative ? baseUrl : undefined);
  } catch {
    return null;
  }

  const protocol = url.protocol.toLowerCase();
  if (protocol === "http:" || protocol === "https:") {
    return { kind: "external", url: url.toString() };
  }
  if (protocol === "mailto:" || protocol === "tel:") {
    return { kind: "handoff", url: trimmed };
  }
  return null;
}

export function isExternalHttpUrl(href: string): boolean {
  return resolvePdfLinkTarget(href)?.kind === "external";
}
