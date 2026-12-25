"use client";

import * as React from "react";
import { Slot as SlotPrimitive } from "radix-ui";

import { Button } from "../../button";
import { MediaReadyState } from "../hooks/usePlayer";
import { useVolume } from "../hooks/useVolume";
import { useMediaStore } from "./mediaProvider";

export interface MuteControlProps extends React.ComponentProps<typeof Button> {
  readonly asChild?: boolean | undefined;
  readonly shortcut?: string | undefined;
}

export function MuteControl({ ref, ...props }: MuteControlProps) {
  const readyState = useMediaStore((state) => state.readyState);
  const muted = useMediaStore((state) => state.muted);
  const { toggleMute } = useVolume();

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
      toggleMute();
    }
  };

  const isDisabled = readyState < MediaReadyState.HAVE_METADATA || userDisabled;

  const getDefaultAriaLabel = () => {
    const shortcutText = shortcut ? ` (keyboard shortcut ${shortcut})` : "";
    const label = muted ? "Unmute" : "Mute";
    return `${label}${shortcutText}`;
  };

  return (
    <Comp
      aria-keyshortcuts={shortcut}
      aria-label={ariaLabelProp ?? getDefaultAriaLabel()}
      data-label="lp-mute-control"
      disabled={isDisabled}
      {...restProps}
      onClick={handleClick}
      ref={ref}
    >
      {children}
    </Comp>
  );
}

MuteControl.displayName = "MuteControl";
