import type { WatermarkConfig } from "@/features/links/shared/utils/linkUtils";

import "server-only";

import type { WatermarkViewerStamp } from "./watermarkUtils";

export type OoxmlFileKind = "docx" | "pptx" | null;

export function detectOoxmlKind(params: {
  type: string | null;
  contentType: string | null;
}): OoxmlFileKind {
  const { type, contentType } = params;
  const ct = (contentType ?? "").toLowerCase();

  // Exact legacy MIME types only: macro-enabled OOXML also contains
  // "ms-powerpoint" but is a normal ZIP package we can stamp.
  const isLegacy =
    ct === "application/msword" || ct === "application/vnd.ms-powerpoint";
  if (isLegacy) return null;

  if (type === "docs" || ct.includes("wordprocessingml")) return "docx";
  if (
    type === "slides" ||
    ct.includes("presentationml") ||
    ct.includes("ms-powerpoint")
  ) {
    return "pptx";
  }
  return null;
}

export async function watermarkOoxmlBuffer(
  buffer: Buffer,
  kind: OoxmlFileKind,
  watermarkConfig: WatermarkConfig,
  viewerStamp: Partial<WatermarkViewerStamp>,
): Promise<Buffer> {
  if (kind === "docx") {
    const { watermarkDocx } = await import("./docxWatermark");
    return watermarkDocx(buffer, watermarkConfig, viewerStamp);
  }
  if (kind === "pptx") {
    const { watermarkPptx } = await import("./pptxWatermark");
    return watermarkPptx(buffer, watermarkConfig, viewerStamp);
  }
  // Never a pass-through: a caller that treats this as watermarked would
  // otherwise ship clean bytes.
  throw new Error("Cannot watermark a non-OOXML file");
}
