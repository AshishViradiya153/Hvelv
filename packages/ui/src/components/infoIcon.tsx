"use client";

import * as React from "react";

import { Info } from "@hvelv/ui/components/icons";

import { cn } from "../lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip";

interface InfoIconProps {
  readonly content: string | React.ReactNode;
  readonly image?: string | undefined;
  readonly imageAlt?: string | undefined;
  readonly className?: string | undefined;
  readonly size?: number | undefined;
  /** Use `span` when nesting inside another button (e.g. TabsTrigger). */
  readonly as?: "button" | "span" | undefined;
}

export function InfoIcon({
  content,
  image,
  imageAlt,
  className,
  size = 14,
  as = "button",
}: InfoIconProps) {
  const triggerClassName = cn(
    "text-muted-foreground hover:text-foreground inline-flex cursor-help items-center justify-center border-0 bg-transparent p-0",
    className,
  );

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {as === "span" ? (
          // For decorative use inside another button; the parent owns the accessible name.
          <span className={triggerClassName} aria-hidden="true">
            <Info
              className="h-3.5 w-3.5"
              style={{ width: size, height: size }}
            />
          </span>
        ) : (
          <button
            type="button"
            className={triggerClassName}
            aria-label="More information"
          >
            <Info
              className="h-3.5 w-3.5"
              style={{ width: size, height: size }}
            />
          </button>
        )}
      </TooltipTrigger>
      <TooltipContent className={cn(image && "max-w-sm")}>
        <div className="space-y-2">
          {image && (
            <div className="relative -mx-3 -mt-1.5 mb-2 overflow-hidden rounded-t-md">
              <img
                src={image}
                alt={imageAlt || "Tooltip image"}
                className="h-auto w-full object-cover"
              />
            </div>
          )}
          <div className={cn("text-center text-xs", image && "px-1")}>
            {typeof content === "string" ? <p>{content}</p> : content}
          </div>
        </div>
      </TooltipContent>
    </Tooltip>
  );
}
