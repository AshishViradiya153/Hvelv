"use client";

import {
  MediaViewer,
  type MediaViewerProps,
} from "@/features/viewer/components/app/viewer/viewers/media/MediaViewer";

export type VideoViewerProps = Omit<MediaViewerProps, "element">;

export function VideoViewer(props: VideoViewerProps) {
  return <MediaViewer element="video" {...props} />;
}
