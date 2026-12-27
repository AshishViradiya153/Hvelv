import type { WatermarkConfig } from "@/features/links/shared/utils/linkUtils";

import "server-only";

import {
  computeOoxmlWatermarkLayout,
  TWIPS_PER_POINT,
  type OoxmlPlacement,
} from "./ooxmlGeometry";
import {
  closeOoxmlPackage,
  ensurePngContentType,
  escapeXml,
  expandSelfClosingElement,
  openOoxmlPackage,
  partRelsPath,
  readText,
  relativePartTarget,
  writeBytes,
  writeText,
} from "./ooxmlPackage";
import {
  safeTemplateReplace,
  type WatermarkViewerStamp,
} from "./watermarkUtils";

const HEADER_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml";
const IMAGE_REL_TYPE =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image";
const HEADER_REL_TYPE =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships/header";

const DEFAULT_PAGE_SIZE = { widthPt: 612, heightPt: 792 }; // US Letter

function parsePageSize(xml: string): {
  widthPt: number;
  heightPt: number;
} {
  const element = xml.match(/<w:pgSz\b[^>]*>/)?.[0];
  if (!element) return DEFAULT_PAGE_SIZE;
  const width = element.match(/\bw:w="(\d+)"/)?.[1];
  const height = element.match(/\bw:h="(\d+)"/)?.[1];
  if (!width || !height) return DEFAULT_PAGE_SIZE;
  return {
    widthPt: Number(width) / TWIPS_PER_POINT,
    heightPt: Number(height) / TWIPS_PER_POINT,
  };
}

/** VML rotation: positive = clockwise. Viewers rotate counter-clockwise. */
function toVmlRotation(ccwDeg: number): number {
  return (360 - ccwDeg) % 360;
}

/** Word `w:color` rejects a leading `#`. */
function ooxmlHexColor(color: string): string {
  return color.trim().replace(/^#/, "");
}

function textWatermarkShape(
  placement: OoxmlPlacement,
  text: string,
  shapeIndex: number,
): string {
  const left = placement.x.toFixed(1);
  const top = placement.y.toFixed(1);
  const width = Math.max(placement.width, 20).toFixed(1);
  const height = Math.max(placement.height, 12).toFixed(1);
  const fontSizeHalfPoints = Math.round(placement.fontSizePt * 2);
  const rotation = toVmlRotation(placement.rotationDeg);
  const opacity = Math.min(1, Math.max(0, placement.opacity)).toFixed(3);
  const hex = ooxmlHexColor(placement.color);

  return (
    `<v:shape id="hvelvWatermark${shapeIndex}" o:spid="_x0000_s${1025 + shapeIndex}" type="#_x0000_t136" ` +
    `style="position:absolute;margin-left:${left}pt;margin-top:${top}pt;width:${width}pt;height:${height}pt;z-index:-251654144;mso-wrap-edited:f;rotation:${rotation}" ` +
    `o:allowincell="f" fillcolor="#${escapeXml(hex)}" strokecolor="none">` +
    `<v:fill opacity="${opacity}"/>` +
    `<v:path o:connecttype="none"/>` +
    `<v:textbox style="mso-fit-shape-to-text:t" inset="0,0,0,0">` +
    `<w:txbxContent><w:p><w:pPr><w:pStyle w:val="Header"/><w:jc w:val="center"/></w:pPr>` +
    `<w:r><w:rPr><w:color w:val="${escapeXml(hex)}"/><w:sz w:val="${fontSizeHalfPoints}"/><w:szCs w:val="${fontSizeHalfPoints}"/></w:rPr>` +
    `<w:t>${escapeXml(text)}</w:t></w:r></w:p></w:txbxContent></v:textbox></v:shape>`
  );
}

function imageWatermarkShape(
  placement: OoxmlPlacement,
  relId: string,
  shapeIndex: number,
): string {
  const left = placement.x.toFixed(1);
  const top = placement.y.toFixed(1);
  const width = Math.max(placement.width, 10).toFixed(1);
  const height = Math.max(placement.height, 10).toFixed(1);
  const rotation = toVmlRotation(placement.rotationDeg);
  const opacity = Math.min(1, Math.max(0, placement.opacity)).toFixed(3);

  return (
    `<v:shape id="hvelvWatermarkImage${shapeIndex}" o:spid="_x0000_s${1100 + shapeIndex}" type="#_x0000_t75" ` +
    `style="position:absolute;margin-left:${left}pt;margin-top:${top}pt;width:${width}pt;height:${height}pt;z-index:-251654144;mso-wrap-edited:f;rotation:${rotation}" ` +
    `o:allowincell="f" stroked="f">` +
    `<v:imagedata o:title="" r:id="${relId}"/>` +
    `<o:opacity v:ext="edit" val="${opacity}"/></v:shape>`
  );
}

function buildWatermarkParagraph(
  texts: OoxmlPlacement[],
  images: OoxmlPlacement[],
  viewerText: string,
  imageRelId: string | null,
): string {
  const shapes: string[] = [];
  let shapeIndex = 0;
  for (const image of images) {
    if (imageRelId) {
      shapes.push(imageWatermarkShape(image, imageRelId, shapeIndex));
      shapeIndex++;
    }
  }
  for (const text of texts) {
    shapes.push(textWatermarkShape(text, viewerText, shapeIndex));
    shapeIndex++;
  }
  return `<w:p><w:pPr><w:pStyle w:val="Header"/></w:pPr>${shapes.join("")}</w:p>`;
}

function readRelationships(
  xml: string | undefined,
): Map<string, { target: string }> {
  const map = new Map<string, { target: string }>();
  if (!xml) return map;
  for (const m of xml.matchAll(
    /<Relationship[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g,
  )) {
    const id = m[1];
    const target = m[2];
    if (id && target) map.set(id, { target });
  }
  return map;
}

/** Rel target → zip part path (relative to word/, or package-absolute if `/`-prefixed). */
function resolvePartPath(target: string): string {
  if (target.startsWith("/")) return target.replace(/^\//, "");
  return `word/${target.replace(/^\//, "")}`;
}

function ensureHeaderNamespaces(headerXml: string): string {
  const additions: string[] = [];
  if (!/xmlns:v=/.test(headerXml)) {
    additions.push('xmlns:v="urn:schemas-microsoft-com:vml"');
  }
  if (!/xmlns:o=/.test(headerXml)) {
    additions.push('xmlns:o="urn:schemas-microsoft-com:office:office"');
  }
  if (!/xmlns:r=/.test(headerXml)) {
    additions.push(
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"',
    );
  }
  if (additions.length === 0) return headerXml;
  return headerXml.replace(/<w:hdr\b/, `<w:hdr ${additions.join(" ")}`);
}

export async function watermarkDocx(
  docxBuffer: Buffer,
  watermarkConfig: WatermarkConfig,
  viewerStamp: Partial<WatermarkViewerStamp>,
): Promise<Buffer> {
  const viewerText = safeTemplateReplace(watermarkConfig.text, viewerStamp);
  const hasText = viewerText.trim().length > 0;
  if (!hasText && !watermarkConfig.image) {
    // A template can resolve to nothing (no email/expiry/org name): never
    // ship the file clean while the caller believes it was stamped.
    throw new Error("Watermark text resolved to empty");
  }

  const parts = openOoxmlPackage(docxBuffer);

  const documentXmlPath = "word/document.xml";
  const rawDocumentXml = readText(parts, documentXmlPath);
  if (rawDocumentXml === undefined) {
    throw new Error("Invalid .docx: missing word/document.xml");
  }
  // Self-closing <w:sectPr/> is one block: expand it so matching and
  // rewriting share a single shape.
  const documentXml = expandSelfClosingElement(rawDocumentXml, "w:sectPr");

  const fallbackSize = parsePageSize(documentXml);
  const relsPath = "word/_rels/document.xml.rels";
  const relsXml = readText(parts, relsPath) ?? "";
  const rels = readRelationships(relsXml);

  // Header references in one section properties block, attribute order
  // independent (generators emit r:id before w:type).
  const headerRefsOf = (sectPrXml: string) =>
    [...sectPrXml.matchAll(/<w:headerReference\b[^>]*>/g)].flatMap((tag) => {
      const type = tag[0].match(/\bw:type="([^"]+)"/)?.[1];
      const id = tag[0].match(/\br:id="([^"]+)"/)?.[1];
      return type && id ? [{ type, id }] : [];
    });
  const sectPrMatches = [
    ...documentXml.matchAll(/<w:sectPr[\s\S]*?<\/w:sectPr>/g),
  ];

  // Map every referenced header (default/first/even) to the page size of a
  // section that references it; first/even pages render from those parts.
  const headerPageSizes = new Map<
    string,
    { widthPt: number; heightPt: number }
  >();
  for (const sectPr of sectPrMatches) {
    const size = parsePageSize(sectPr[0]);
    for (const ref of headerRefsOf(sectPr[0])) {
      const target = rels.get(ref.id)?.target;
      if (!target) continue;
      const partPath = resolvePartPath(target);
      if (parts[partPath] && !headerPageSizes.has(partPath)) {
        headerPageSizes.set(partPath, size);
      }
    }
  }

  const layoutsBySize = new Map<
    string,
    ReturnType<typeof computeOoxmlWatermarkLayout>
  >();
  const layoutFor = (widthPt: number, heightPt: number) => {
    const key = `${widthPt}x${heightPt}`;
    let layout = layoutsBySize.get(key);
    if (!layout) {
      layout = computeOoxmlWatermarkLayout({
        config: watermarkConfig,
        viewerText,
        pageWidthPt: widthPt,
        pageHeightPt: heightPt,
      });
      layoutsBySize.set(key, layout);
    }
    return layout;
  };

  const anyLayout = layoutFor(fallbackSize.widthPt, fallbackSize.heightPt);
  if (anyLayout.texts.length === 0 && anyLayout.images.length === 0) {
    return docxBuffer;
  }

  let imageRelId: string | null = null;
  if (anyLayout.images.length > 0 && watermarkConfig.image) {
    const { fetchWatermarkImageBytes } = await import("./watermarkImageConfig");
    const imageBytes = await fetchWatermarkImageBytes(
      watermarkConfig.image.url,
    );
    writeBytes(
      parts,
      "word/media/hvelv-watermark-logo.png",
      new Uint8Array(imageBytes),
    );
    imageRelId = "rIdHvelvWatermarkImage";
    ensurePngContentType(parts);
  }

  const headerRelId = "rIdHvelvWatermarkHeader";
  const headerPartName = "headerHvelvWatermark.xml";

  {
    let stampedHeaders = 0;
    for (const [headerPartPath, size] of headerPageSizes) {
      const headerXml = readText(parts, headerPartPath);
      if (headerXml === undefined) continue;
      const layout = layoutFor(size.widthPt, size.heightPt);
      const paragraph = buildWatermarkParagraph(
        layout.texts,
        layout.images,
        viewerText,
        imageRelId,
      );
      if (!paragraph) continue;
      const withNs = ensureHeaderNamespaces(
        expandSelfClosingElement(headerXml, "w:hdr"),
      );
      const stampedXml = withNs.replace(
        /<\/w:hdr>/,
        () => `${paragraph}</w:hdr>`,
      );
      // A header without a closing tag has nowhere to insert the stamp and
      // must not count as stamped.
      if (stampedXml === withNs) continue;
      stampedHeaders += 1;
      writeText(parts, headerPartPath, stampedXml);

      if (imageRelId) {
        const headerRelsPath = partRelsPath(headerPartPath);
        const imageTarget = relativePartTarget(
          headerPartPath,
          "word/media/hvelv-watermark-logo.png",
        );
        const headerRels =
          readText(parts, headerRelsPath) ??
          `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`;
        writeText(
          parts,
          headerRelsPath,
          headerRels.replace(
            /<\/Relationships>/,
            `<Relationship Id="${imageRelId}" Type="${IMAGE_REL_TYPE}" Target="${imageTarget}"/></Relationships>`,
          ),
        );
      }
    }
    const everySectionHasDefault =
      sectPrMatches.length > 0 &&
      sectPrMatches.every((m) =>
        headerRefsOf(m[0]).some((r) => r.type === "default"),
      );
    if (everySectionHasDefault) {
      // Fail closed: one stamped header is not enough - every referenced
      // header part must carry the stamp or some pages ship clean.
      if (
        headerPageSizes.size === 0 ||
        stampedHeaders !== headerPageSizes.size
      ) {
        throw new Error("Failed to apply watermark to this document");
      }
      return closeOoxmlPackage(parts);
    }
    // Some (or all) sections lack a default header: fall through to Path B,
    // which creates one. Existing first/even parts above stay stamped, and a
    // part that could not be stamped still fails the export closed.
    if (headerPageSizes.size > 0 && stampedHeaders !== headerPageSizes.size) {
      throw new Error("Failed to apply watermark to this document");
    }
  }

  const paragraph = buildWatermarkParagraph(
    anyLayout.texts,
    anyLayout.images,
    viewerText,
    imageRelId,
  );

  const headerPath = `word/${headerPartName}`;
  writeText(
    parts,
    headerPath,
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ` +
      `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ` +
      `xmlns:v="urn:schemas-microsoft-com:vml" ` +
      `xmlns:o="urn:schemas-microsoft-com:office:office">${paragraph}</w:hdr>`,
  );

  const contentTypesPath = "[Content_Types].xml";
  const contentTypes = readText(parts, contentTypesPath);
  if (contentTypes !== undefined) {
    writeText(
      parts,
      contentTypesPath,
      contentTypes.replace(
        /<\/Types>/,
        `<Override PartName="/${headerPath}" ContentType="${HEADER_CONTENT_TYPE}"/></Types>`,
      ),
    );
  }

  writeText(
    parts,
    relsPath,
    relsXml.replace(
      /<\/Relationships>/,
      `<Relationship Id="${headerRelId}" Type="${HEADER_REL_TYPE}" Target="${headerPartName}"/></Relationships>`,
    ),
  );

  if (imageRelId) {
    writeText(
      parts,
      `word/_rels/${headerPartName}.rels`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="${imageRelId}" Type="${IMAGE_REL_TYPE}" Target="media/hvelv-watermark-logo.png"/>` +
        `</Relationships>`,
    );
  }

  let referencedSections = 0;
  const updatedDocumentXml = documentXml.replace(
    /<w:sectPr([^>]*)>([\s\S]*?)<\/w:sectPr>/g,
    (sectPr, attrs: string, inner: string) => {
      if (headerRefsOf(inner).some((r) => r.type === "default")) {
        return sectPr;
      }
      referencedSections += 1;
      const reference = `<w:headerReference w:type="default" r:id="${headerRelId}"/>`;
      return `<w:sectPr${attrs}>${reference}${inner}</w:sectPr>`;
    },
  );
  // A header part no section references stamps nothing.
  if (referencedSections === 0) {
    throw new Error("Failed to apply watermark to this document");
  }
  writeText(parts, documentXmlPath, updatedDocumentXml);

  return closeOoxmlPackage(parts);
}
