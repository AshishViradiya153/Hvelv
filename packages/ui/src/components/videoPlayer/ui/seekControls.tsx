"use client";

import * as React from "react";
import { Slot as SlotPrimitive } from "radix-ui";

import { Button } from "../../button";
import { MediaReadyState } from "../hooks/usePlayer";
import { useSeek } from "../hooks/useSeek";
import { useMediaStore } from "./mediaProvider";

export interface SeekControlProps extends React.ComponentProps<typeof Button> {
  readonly asChild?: boolean | undefined;
  readonly offset: number;
  readonly shortcut?: string | undefined;
}

export function SeekControl({ ref, ...props }: SeekControlProps) {
  const readyState = useMediaStore((state) => state.readyState);
  const { seek } = useSeek();

  const {
    "aria-label": ariaLabelProp,
    asChild = false,
    children,
    disabled: userDisabled,
    offset,
    onClick,
    shortcut,
    ...restProps
  } = props;

  const Comp = asChild ? SlotPrimitive.Slot : Button;

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    onClick?.(event);
    if (!event.defaultPrevented) {
      seek(offset);
    }
  };

  const isDisabled = readyState < MediaReadyState.HAVE_METADATA || userDisabled;

  const getDefaultAriaLabel = () => {
    const shortcutText = shortcut ? ` (keyboard shortcut ${shortcut})` : "";
    const direction = offset >= 0 ? "Forward" : "Backward";
    const absOffset = Math.abs(offset);
    return `${direction} ${absOffset} seconds${shortcutText}`;
  };

  return (
    <Comp
      aria-keyshortcuts={shortcut}
      aria-label={ariaLabelProp ?? getDefaultAriaLabel()}
      data-label="lp-seek-control"
      disabled={isDisabled}
      {...restProps}
      onClick={handleClick}
      ref={ref}
    >
      {children}
    </Comp>
  );
}

SeekControl.displayName = "SeekControl";
