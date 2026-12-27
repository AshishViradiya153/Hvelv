import { contentWidth } from "@hvelv/ui/lib/viewerSize";

export function getPdfPageDisplaySize(options: {
  metaWidth?: number | null | undefined;
  metaHeight?: number | null | undefined;
  viewportWidth: number;
  sidePaddingPx: number;
  zoom: number;
  baseWidthPx?: number | undefined;
}): { widthPx: number; heightPx: number; aspectRatio: number } {
  const fitWidthPx = contentWidth(options.viewportWidth, options.sidePaddingPx);
  const metaWidth = options.metaWidth ?? 0;
  const metaHeight = options.metaHeight ?? 0;
  const aspectRatio =
    metaWidth > 0 && metaHeight > 0 ? metaHeight / metaWidth : 1.41421356237;
  let baseWidthPx = fitWidthPx;
  if (options.baseWidthPx && options.baseWidthPx > 0) {
    baseWidthPx = Math.min(fitWidthPx, options.baseWidthPx);
  } else if (metaWidth > 0) {
    baseWidthPx = Math.min(fitWidthPx, metaWidth);
  }
  const widthPx = Math.max(1, baseWidthPx * options.zoom);
  const heightPx = Math.max(1, widthPx * aspectRatio);
  return { widthPx, heightPx, aspectRatio };
}
