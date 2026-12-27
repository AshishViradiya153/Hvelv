export interface PdfViewerPage {
  url: string;
  pageNumber: number;
  file?: string | undefined;
  pageLinks?: Array<{ href: string; coords: string }> | undefined;
  metadata?:
    | {
        width?: number | undefined;
        height?: number | undefined;
        scaleFactor?: number | undefined;
        originalWidth?: number | undefined;
        originalHeight?: number | undefined;
      }
    | undefined;
}
