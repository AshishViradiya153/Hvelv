interface PdfLinkPageMetadata {
  originalWidth?: number | undefined;
  width?: number | undefined;
  scaleFactor?: number | undefined;
}

interface PdfLinkPageLike {
  metadata?: PdfLinkPageMetadata | undefined;
}

export function getPdfLinkScaleFactor(
  page: PdfLinkPageLike | null,
  displayWidth: number,
): number {
  const metadata = page?.metadata;
  if (!metadata) return 1;

  const originalWidthPoints =
    metadata.originalWidth ||
    (metadata.width && metadata.scaleFactor
      ? metadata.width / metadata.scaleFactor
      : undefined);

  if (!originalWidthPoints) return 1;
  return displayWidth / originalWidthPoints;
}

/** Image maps require integer coordinates; expand bounds when rounding. */
export function scalePdfLinkCoords(
  coords: string,
  scaleFactor: number,
): string {
  if (!coords) return "";
  return coords
    .split(",")
    .map((coord, index) => {
      const scaled = parseFloat(coord) * scaleFactor;
      return index < 2 ? Math.floor(scaled) : Math.ceil(scaled);
    })
    .join(",");
}
