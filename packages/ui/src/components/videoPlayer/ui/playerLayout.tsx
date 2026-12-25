"use client";

import * as React from "react";

import { cn } from "../../../lib/utils";

export interface PlayerContainerProps extends React.ComponentProps<"div"> {
  readonly className?: string | undefined;
}

export function PlayerContainer({
  children,
  className,
  ref,
  ...props
}: PlayerContainerProps) {
  return (
    <div
      className={cn(
        "text-primary relative z-20 aspect-(--aspect-ratio) w-full overflow-hidden",
        className,
      )}
      data-layout-type="player-container"
      ref={ref}
      {...props}
    >
      {children}
    </div>
  );
}

PlayerContainer.displayName = "PlayerContainer";

export interface ControlsContainerProps extends React.ComponentProps<"div"> {
  readonly className?: string | undefined;
}

export function ControlsContainer({
  children,
  className,
  ref,
  ...props
}: ControlsContainerProps) {
  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-0 isolate flex flex-col contain-strict",
        className,
      )}
      data-layout-type="controls-container"
      ref={ref}
      {...props}
    >
      {children}
    </div>
  );
}

ControlsContainer.displayName = "ControlsContainer";
