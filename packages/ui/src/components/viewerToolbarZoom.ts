export const SHEET_VIEWER_ZOOM_OPTIONS = [0.75, 1, 1.25, 1.5, 2] as const;
export const IMAGE_VIEWER_ZOOM_OPTIONS = [
  0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3,
] as const;
export const PDF_VIEWER_ZOOM_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

export type SheetViewerZoomLevel = (typeof SHEET_VIEWER_ZOOM_OPTIONS)[number];
export type ImageViewerZoomLevel = (typeof IMAGE_VIEWER_ZOOM_OPTIONS)[number];

export function formatViewerFileName(
  fileName: string | undefined,
  url: string,
  fallback: string,
) {
  if (fileName?.trim()) return fileName;

  const pathname = url.split(/[?#]/)[0] ?? "";
  const rawName = pathname.split("/").pop() || fallback;

  try {
    return decodeURIComponent(rawName);
  } catch {
    return rawName;
  }
}

export function snapDiscreteZoom<T extends readonly number[]>(
  options: T,
  value: number,
): T[number] {
  const exact = options.find((option) => option === value);
  if (exact !== undefined) return exact;

  return options.reduce((closest, option) =>
    Math.abs(option - value) < Math.abs(closest - value) ? option : closest,
  );
}

export function stepDiscreteZoom<T extends readonly number[]>(
  options: T,
  current: number,
  direction: -1 | 1,
): T[number] {
  const snapped = snapDiscreteZoom(options, current);
  const index = options.indexOf(snapped);
  const nextIndex = Math.min(
    options.length - 1,
    Math.max(0, index + direction),
  );

  return options[nextIndex] ?? snapped;
}
