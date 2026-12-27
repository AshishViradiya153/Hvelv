"use client";

import {
  MediaViewer,
  type MediaViewerProps,
} from "@/features/viewer/components/app/viewer/viewers/media/MediaViewer";

export type AudioViewerProps = Omit<MediaViewerProps, "element">;

export function AudioViewer(props: AudioViewerProps) {
  return <MediaViewer element="audio" {...props} />;
}
