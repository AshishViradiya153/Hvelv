/** PDF: origin bottom-left, points, Y up. Image/canvas: origin top-left, pixels, Y down. */

interface PdfBoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ImageBoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PageMetadata {
  width?: number | undefined;
  height?: number | undefined;
  originalWidth?: number | undefined;
  originalHeight?: number | undefined;
  scaleFactor?: number | undefined;
}

export interface CoordTransformOptions {
  pdfBbox: PdfBoundingBox;
  pdfPageWidth: number;
  pdfPageHeight: number;
  imageWidth: number;
  imageHeight: number;
}

export function pdfToImageCoords(
  params: CoordTransformOptions,
): ImageBoundingBox {
  const { pdfBbox, pdfPageWidth, pdfPageHeight, imageWidth, imageHeight } =
    params;

  const scaleX = imageWidth / pdfPageWidth;
  const scaleY = imageHeight / pdfPageHeight;

  const imageX = pdfBbox.x * scaleX;

  // Flip Y: the PDF bbox top edge is pdfPageHeight - (y + height).
  const pdfTopEdge = pdfPageHeight - (pdfBbox.y + pdfBbox.height);
  const imageY = pdfTopEdge * scaleY;

  const imageWidth_scaled = pdfBbox.width * scaleX;
  const imageHeight_scaled = pdfBbox.height * scaleY;

  return {
    x: imageX,
    y: imageY,
    width: imageWidth_scaled,
    height: imageHeight_scaled,
  };
}

/** Page dimensions in PDF points (not pixels). */
export function getPdfPageDimensions(metadata: PageMetadata): {
  width: number;
  height: number;
} {
  if (metadata.originalWidth && metadata.originalHeight) {
    return {
      width: metadata.originalWidth,
      height: metadata.originalHeight,
    };
  }

  // Fallback: renderedDimensions / scaleFactor = pdfDimensions
  if (metadata.width && metadata.height && metadata.scaleFactor) {
    return {
      width: metadata.width / metadata.scaleFactor,
      height: metadata.height / metadata.scaleFactor,
    };
  }

  if (metadata.width && metadata.height) {
    return {
      width: metadata.width,
      height: metadata.height,
    };
  }

  // Letter size (8.5 x 11 in = 612 x 792 points)
  return {
    width: 612,
    height: 792,
  };
}
