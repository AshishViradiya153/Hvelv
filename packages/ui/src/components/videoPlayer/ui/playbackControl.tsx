"use client";

import * as React from "react";
import { Slot as SlotPrimitive } from "radix-ui";

import { Button } from "../../button";
import { MediaReadyState, usePlayer } from "../hooks/usePlayer";
import { useMediaStore } from "./mediaProvider";

interface PlaybackControlProps extends React.ComponentProps<typeof Button> {
  readonly asChild?: boolean | undefined;
  readonly shortcut?: string | undefined;
}

export function PlaybackControl({ ref, ...props }: PlaybackControlProps) {
  const status = useMediaStore((state) => state.status);
  const readyState = useMediaStore((state) => state.readyState);
  const { togglePaused } = usePlayer();

  const {
    "aria-label": ariaLabelProp,
    asChild = false,
    children,
    disabled: userDisabled,
    onClick,
    shortcut,
    ...restProps
  } = props;

  const Comp = asChild ? SlotPrimitive.Slot : Button;

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    onClick?.(event);
    if (!event.defaultPrevented) {
      togglePaused();
    }
  };

  const isDisabled =
    readyState < MediaReadyState.HAVE_CURRENT_DATA ||
    status === "buffering" ||
    userDisabled;

  const getDefaultAriaLabel = () => {
    const shortcutText = shortcut ? ` (keyboard shortcut ${shortcut})` : "";
    const labels = {
      default: "Play",
      ended: "Replay",
      playing: "Pause",
    };

    const label =
      status === "ended"
        ? labels.ended
        : status === "playing"
          ? labels.playing
          : labels.default;
    return `${label}${shortcutText}`;
  };

  return (
    <Comp
      aria-keyshortcuts={shortcut}
      aria-label={ariaLabelProp ?? getDefaultAriaLabel()}
      data-label="lp-playback-control"
      disabled={isDisabled}
      {...restProps}
      onClick={handleClick}
      ref={ref}
    >
      {children}
    </Comp>
  );
}

PlaybackControl.displayName = "PlaybackControl";
