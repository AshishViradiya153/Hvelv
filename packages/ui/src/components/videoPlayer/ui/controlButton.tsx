"use client";

import * as React from "react";

import { cn } from "../../../lib/utils";
import { Button } from "../../button";

export function MediaControlButton({
  icon,
  tooltip,
  round = false,
  busy = false,
  onClick,
  disabled,
}: {
  icon: React.ReactNode;
  tooltip: string;
  round?: boolean | undefined;
  busy?: boolean | undefined;
  onClick?: (() => void) | undefined;
  disabled?: boolean | undefined;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      tooltip={tooltip}
      icon={icon}
      onClick={onClick}
      disabled={disabled || busy}
      className={cn(
        "cursor-pointer border-transparent bg-transparent text-white transition-colors duration-150 hover:bg-white/10 hover:text-white focus-visible:bg-white/10 focus-visible:ring-white/20 active:scale-[0.97]",
        round && "rounded-full",
      )}
    />
  );
}
