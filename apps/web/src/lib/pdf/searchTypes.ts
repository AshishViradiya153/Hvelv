export const MIN_QUERY_LENGTH = 3;
export const MAX_QUERY_LENGTH = 200;

export interface PdfSearchBBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PdfSearchMatch {
  pageNumber: number;
  text: string;
  fullLine?: string | undefined;
  heading?: string | undefined;
  bbox: PdfSearchBBox;
}
