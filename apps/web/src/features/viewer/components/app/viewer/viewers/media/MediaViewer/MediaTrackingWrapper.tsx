import { useMediaTracking } from "@/lib/tracking/useMediaTracking";
import { useTrackingState } from "@/lib/tracking/useTrackingState";

import type { MediaViewerProps } from "./types";

type MediaTrackingWrapperProps = Pick<
  MediaViewerProps,
  | "element"
  | "linkId"
  | "documentId"
  | "viewerId"
  | "organizationId"
  | "dataRoomId"
  | "versionNumber"
  | "isPreview"
> & { viewId: string };

export function MediaTrackingWrapper({
  element,
  linkId,
  documentId,
  viewId,
  viewerId,
  organizationId,
  dataRoomId,
  versionNumber,
  isPreview,
}: MediaTrackingWrapperProps) {
  useMediaTracking(
    {
      linkId,
      documentId,
      viewId,
      viewerId,
      organizationId,
      dataroomId: dataRoomId,
      versionNumber,
      isPreview,
    },
    useTrackingState(),
    { supportsFullscreen: element === "video" },
  );

  return null;
}
