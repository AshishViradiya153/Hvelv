export interface AgreementAcceptance {
  id: string;
  viewerName: string | null;
  viewerEmail: string | null;
  acceptedAt: string;
  linkId: string | null;
  linkName: string | null;
  viewId: string;
  dataRoomId: string | null;
  dataRoomName: string | null;
  agreementDocumentId: string;
  agreementDocumentName: string | null;
  documentVersionId: string;
  versionNumber: number;
}

export interface AgreementAcceptances {
  acceptances: AgreementAcceptance[];
  total: number;
  pageCount: number;
  servedPage: number;
  /** Present in cursor mode (null = walk complete); absent in offset mode. */
  nextCursor?: string | null | undefined;
}
