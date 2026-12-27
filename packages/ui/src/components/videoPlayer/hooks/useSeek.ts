"use client";

import { useMediaStore } from "../ui/mediaProvider";

export function useSeek() {
  const mediaRef = useMediaStore((state) => state.mediaRef);

  function seek(offset: number) {
    if (!mediaRef.current) {
      return;
    }

    const media = mediaRef.current;
    const newTime = media.currentTime + offset;

    media.currentTime = Math.max(0, Math.min(newTime, media.duration || 0));
  }

  return {
    seek,
  };
}
