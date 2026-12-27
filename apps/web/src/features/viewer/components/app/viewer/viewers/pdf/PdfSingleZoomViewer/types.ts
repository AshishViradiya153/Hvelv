import type { CustomField } from "@/features/viewer/components/app/panels/CustomFieldsForm";

export type PdfPage = {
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
};

export interface PdfSingleZoomViewerProps {
  pages: PdfPage[];
  totalPages?: number | undefined;
  allowDownload?: boolean | undefined;
  guards?: boolean | undefined;
  enableSearch?: boolean | undefined;
  linkId: string;
  documentId: string;
  viewId?: string | undefined;
  viewerId?: string | null | undefined;
  assetToken?: string | null | undefined;
  previewToken?: string | null | undefined;
  organizationId?: string | undefined;
  dataRoomId?: string | undefined;
  versionNumber?: number | undefined;
  isPreview?: boolean | undefined;
  domain?: string | null | undefined;
  domainKey?: string | null | undefined;
  customFields?: CustomField[] | null | undefined;
}
