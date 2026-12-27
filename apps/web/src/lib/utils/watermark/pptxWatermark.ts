import type { WatermarkConfig } from "@/features/links/shared/utils/linkUtils";

import "server-only";

import {
  computeOoxmlWatermarkLayout,
  EMU_PER_POINT,
  type OoxmlPlacement,
} from "./ooxmlGeometry";
import {
  closeOoxmlPackage,
  ensurePngContentType,
  escapeXml,
  openOoxmlPackage,
  partRelsPath,
  readText,
  writeBytes,
  writeText,
} from "./ooxmlPackage";
import {
  safeTemplateReplace,
  type WatermarkViewerStamp,
} from "./watermarkUtils";

const IMAGE_REL_TYPE =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image";

const DEFAULT_SLIDE_SIZE = {
  widthPt: 12192000 / EMU_PER_POINT, // 13.33in (16:9)
  heightPt: 6858000 / EMU_PER_POINT, // 7.5in
};

/** DrawingML rot: 60000ths of a degree, positive = clockwise (viewer is CCW). */
function toDrawingMlRotation(ccwDeg: number): number {
  return Math.round(((360 - ccwDeg) % 360) * 60000);
}

function buildShapeXml(
  placement: OoxmlPlacement & { imageRelId?: string | undefined },
  text: string,
  isImage: boolean,
  shapeId: number,
): string {
  const x = Math.round(placement.x * EMU_PER_POINT);
  const y = Math.round(placement.y * EMU_PER_POINT);
  const cx = Math.max(1, Math.round(placement.width * EMU_PER_POINT));
  const cy = Math.max(1, Math.round(placement.height * EMU_PER_POINT));
  const rot = toDrawingMlRotation(placement.rotationDeg);
  const color = escapeXml(placement.color.replace(/^#/, ""));
  // DrawingML alpha: 100000 = fully opaque.
  const alpha = Math.round(
    Math.min(1, Math.max(0, placement.opacity)) * 100000,
  );

  if (isImage && placement.imageRelId) {
    return (
      `<p:pic>` +
      `<p:nvPicPr><p:cNvPr id="${shapeId}" name="hvelvWatermark"/><p:cNvPicPr/></p:nvPicPr>` +
      `<p:blipFill><a:blip r:embed="${placement.imageRelId}"><a:alphaModFix amt="${alpha}"/></a:blip><a:stretch><a:fillRect/></a:stretch></p:blipFill>` +
      `<p:spPr><a:xfrm rot="${rot}"><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm></p:spPr>` +
      `</p:pic>`
    );
  }

  return (
    `<p:sp>` +
    `<p:nvSpPr><p:cNvPr id="${shapeId}" name="hvelvWatermark"/><p:cNvSpPr txBox="1"/></p:nvSpPr>` +
    `<p:spPr><a:xfrm rot="${rot}"><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>` +
    `<p:txBody><a:bodyPr wrap="none"><a:spAutoFit/></a:bodyPr><a:lstStyle/>` +
    `<a:p><a:pPr algn="ctr"/><a:r><a:rPr lang="en-US" sz="${Math.round(
      placement.fontSizePt * 100,
    )}" dirty="0">` +
    `<a:solidFill><a:srgbClr val="${color}"><a:alpha val="${alpha}"/></a:srgbClr></a:solidFill>` +
    `</a:rPr><a:t>${escapeXml(text)}</a:t></a:r></a:p>` +
    `</p:txBody></p:sp>`
  );
}

function parseSlideSize(presentationXml: string): {
  widthPt: number;
  heightPt: number;
} {
  const match = presentationXml.match(/<p:sldSz[^>]*cx="(\d+)"[^>]*cy="(\d+)"/);
  if (!match) return DEFAULT_SLIDE_SIZE;
  return {
    widthPt: Number(match[1]) / EMU_PER_POINT,
    heightPt: Number(match[2]) / EMU_PER_POINT,
  };
}

function maxExistingShapeId(slideXml: string): number {
  let max = 0;
  for (const m of slideXml.matchAll(/<p:cNvPr[^>]*\bid="(\d+)"/g)) {
    const id = Number(m[1]);
    if (Number.isInteger(id) && id > max) max = id;
  }
  return max;
}

function buildShapesXml(
  layout: ReturnType<typeof computeOoxmlWatermarkLayout>,
  viewerText: string,
  imageRelId: string | null,
  startShapeId: number,
): string {
  const parts: string[] = [];
  let shapeId = startShapeId;
  for (const image of layout.images) {
    parts.push(
      buildShapeXml(
        { ...image, imageRelId: imageRelId ?? undefined },
        "",
        true,
        shapeId,
      ),
    );
    shapeId++;
  }
  for (const text of layout.texts) {
    parts.push(buildShapeXml(text, viewerText, false, shapeId));
    shapeId++;
  }
  return parts.join("");
}

function injectShapes(slideXml: string, shapesXml: string): string {
  // Function replacer: shapesXml may contain $&, $', $1 from user text.
  return slideXml.replace(
    /(<\/p:spTree>)/,
    (_match, tag: string) => shapesXml + tag,
  );
}

export async function watermarkPptx(
  pptxBuffer: Buffer,
  watermarkConfig: WatermarkConfig,
  viewerStamp: Partial<WatermarkViewerStamp>,
): Promise<Buffer> {
  const viewerText = safeTemplateReplace(watermarkConfig.text, viewerStamp);
  const hasText = viewerText.trim().length > 0;
  if (!hasText && !watermarkConfig.image) {
    // A template can resolve to nothing: never ship the file clean.
    throw new Error("Watermark text resolved to empty");
  }

  const parts = openOoxmlPackage(pptxBuffer);

  const presentationPath = "ppt/presentation.xml";
  const presentationXml = readText(parts, presentationPath);
  const { widthPt, heightPt } = parseSlideSize(presentationXml ?? "");

  const layout = computeOoxmlWatermarkLayout({
    config: watermarkConfig,
    viewerText,
    pageWidthPt: widthPt,
    pageHeightPt: heightPt,
  });

  if (layout.texts.length === 0 && layout.images.length === 0) {
    return pptxBuffer;
  }

  let imageRelId: string | null = null;
  if (layout.images.length > 0 && watermarkConfig.image) {
    const { fetchWatermarkImageBytes } = await import("./watermarkImageConfig");
    const imageBytes = await fetchWatermarkImageBytes(
      watermarkConfig.image.url,
    );
    writeBytes(
      parts,
      "ppt/media/hvelv-watermark-logo.png",
      new Uint8Array(imageBytes),
    );
    imageRelId = "rIdHvelvWatermarkImage";
    ensurePngContentType(parts);
  }

  const slideFiles = Object.keys(parts).filter((name) =>
    /^ppt\/slides\/slide\d+\.xml$/.test(name),
  );

  let stampedSlides = 0;
  for (const slidePath of slideFiles) {
    const slideXml = readText(parts, slidePath);
    if (slideXml === undefined) continue;

    const shapesXml = buildShapesXml(
      layout,
      viewerText,
      imageRelId,
      maxExistingShapeId(slideXml) + 1,
    );

    const updated = injectShapes(slideXml, shapesXml);
    if (updated === slideXml) continue;
    stampedSlides += 1;
    writeText(parts, slidePath, updated);

    if (imageRelId) {
      const relsPath = partRelsPath(slidePath);
      const relsXml =
        readText(parts, relsPath) ??
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`;
      writeText(
        parts,
        relsPath,
        relsXml.replace(
          /<\/Relationships>/,
          `<Relationship Id="${imageRelId}" Type="${IMAGE_REL_TYPE}" Target="../media/hvelv-watermark-logo.png"/></Relationships>`,
        ),
      );
    }
  }

  // Fail closed: every slide must take the stamp - a deck where even one
  // slide ships clean is not watermarked.
  if (slideFiles.length === 0 || stampedSlides !== slideFiles.length) {
    throw new Error("Failed to apply watermark to this document");
  }
  return closeOoxmlPackage(parts);
}
