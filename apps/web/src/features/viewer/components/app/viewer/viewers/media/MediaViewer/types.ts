export type MediaElement = "audio" | "video";

export interface MediaViewerProps {
  element: MediaElement;
  file?: string | undefined;
  linkId: string;
  documentId: string;
  viewId?: string | undefined;
  viewAssetToken?: string | undefined;
  viewerId?: string | null | undefined;
  organizationId?: string | undefined;
  dataRoomId?: string | undefined;
  versionNumber?: number | undefined;
  allowDownload?: boolean | undefined;
  enableQA?: boolean | undefined;
  guards?: boolean | undefined;
  isPreview?: boolean | undefined;
  pauseWhenMuted?: boolean | undefined;
  disablePlaybackSpeedChange?: boolean | undefined;
  disableFastForward?: boolean | undefined;
  domain?: string | null | undefined;
  domainKey?: string | null | undefined;
}
