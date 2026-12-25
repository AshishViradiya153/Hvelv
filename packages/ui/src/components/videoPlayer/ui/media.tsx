"use client";

import * as React from "react";

import { composeRefs } from "../../../lib/composeRefs";
import { useMediaStore } from "./mediaProvider";

export type MediaProps =
  | (React.AudioHTMLAttributes<HTMLAudioElement> & { as: "audio" })
  | (React.VideoHTMLAttributes<HTMLVideoElement> & {
      as: "video";
    });

export function Media({
  ref,
  ...props
}: MediaProps & { ref?: React.Ref<HTMLMediaElement> | undefined }) {
  const { as: Element = "video", ...etc } = props;
  const mediaRef = React.useRef<HTMLMediaElement>(null);
  const setMediaRef = useMediaStore((state) => state.setMediaRef);
  const status = useMediaStore((state) => state.status);

  React.useLayoutEffect(() => {
    if (!mediaRef.current) {
      return;
    }

    setMediaRef(mediaRef);

    return () => {
      // Release the store's reference on unmount; otherwise it pins the
      // detached element (and its media resource) for the provider's lifetime.
      setMediaRef({ current: null });
    };
  }, [setMediaRef]);

  return (
    <Element
      aria-busy={status === "buffering"}
      controls={false}
      ref={composeRefs(ref, mediaRef)}
      {...etc}
    />
  );
}

Media.displayName = "Media";
