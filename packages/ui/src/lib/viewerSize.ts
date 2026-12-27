export type NaturalSize = {
  width: number;
  height: number;
};

const MIN_VIEWER_WIDTH = 320;
const DEFAULT_ASPECT = 1.414;

export function contentWidth(
  viewportWidth: number,
  padding: number,
  minWidth = MIN_VIEWER_WIDTH,
) {
  if (viewportWidth <= 0) return Math.max(0, minWidth);
  return Math.max(1, viewportWidth - padding * 2);
}

export function displaySize({
  natural,
  contentWidth: maxWidth,
  zoom,
  aspect = DEFAULT_ASPECT,
}: {
  natural?: NaturalSize | null | undefined;
  contentWidth: number;
  zoom: number;
  aspect?: number | undefined;
}) {
  if (!natural?.width || !natural.height) {
    return {
      width: maxWidth,
      height: maxWidth * aspect,
    };
  }

  const baseWidth = Math.min(maxWidth, natural.width);
  const width = Math.max(1, baseWidth * zoom);
  const ratio = natural.height / natural.width;

  return {
    width,
    height: Math.max(1, width * ratio),
  };
}

export function scrollSize({
  viewport,
  display,
  padding,
  gap = padding,
}: {
  viewport: { width: number; height: number };
  display: { width: number; height: number };
  padding: number;
  gap?: number | undefined;
}) {
  return {
    width: Math.max(viewport.width, display.width + padding * 2),
    height: Math.max(viewport.height, display.height + padding + gap),
  };
}
