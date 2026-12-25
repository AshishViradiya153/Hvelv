"use client";

import * as React from "react";

import { MinusCircle, PlusCircle, X } from "@hvelv/ui/components/icons";

import { cn } from "../lib/utils";
import { Button, type ButtonProps } from "./button";
import { PopoverSelect } from "./popoverSelect";
import { Separator } from "./separator";
import { stepDiscreteZoom } from "./viewerToolbarZoom";

const TOOLBAR_SEPARATOR_CLASS =
  "mx-1 self-center data-[orientation=vertical]:h-4";

const TOOLBAR_ACTIVE_CLASS =
  "bg-accent text-accent-foreground hover:bg-accent hover:text-accent-foreground";

export function ViewerToolbarIconButton({
  label,
  icon,
  loading,
  pressed = false,
  className,
  ...props
}: Omit<ButtonProps, "icon" | "tooltip" | "text"> & {
  label: string;
  icon: React.ReactNode;
  pressed?: boolean | undefined;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      aria-pressed={pressed}
      tooltip={label}
      icon={icon}
      loading={loading}
      className={cn(pressed && TOOLBAR_ACTIVE_CLASS, className)}
      {...props}
    />
  );
}

export function ViewerToolbarSeparator() {
  return (
    <Separator orientation="vertical" className={TOOLBAR_SEPARATOR_CLASS} />
  );
}

export function ViewerToolbarZoomControls<T extends readonly number[]>({
  options,
  zoom,
  onZoomChange,
  disabled = false,
}: {
  options: T;
  zoom: number;
  onZoomChange: (zoom: T[number]) => void;
  disabled?: boolean | undefined;
}) {
  const minZoom = options[0] ?? 1;
  const maxZoom = options.at(-1) ?? minZoom;

  return (
    <div className="flex flex-none items-center gap-1">
      <ViewerToolbarIconButton
        label="Zoom out"
        icon={<MinusCircle className="size-4" />}
        disabled={disabled || zoom <= minZoom}
        onClick={() => onZoomChange(stepDiscreteZoom(options, zoom, -1))}
      />
      <PopoverSelect
        options={options.map((option) => ({
          value: option.toString(),
          label: `${Math.round(option * 100)}%`,
        }))}
        value={zoom.toString()}
        onValueChange={(value) => onZoomChange(Number(value))}
        variant="ghost"
        disabled={disabled}
        align="end"
        ariaLabel="Zoom level"
        className="w-[84px] min-w-[84px] font-normal"
      />
      <ViewerToolbarIconButton
        label="Zoom in"
        icon={<PlusCircle className="size-4" />}
        disabled={disabled || zoom >= maxZoom}
        onClick={() => onZoomChange(stepDiscreteZoom(options, zoom, 1))}
      />
    </div>
  );
}

export function ViewerPreviewToolbar({
  fileName,
  srLabel,
  onClose,
  children,
}: {
  fileName?: string | undefined;
  srLabel: string;
  onClose?: (() => void) | undefined;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-background relative flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
      {fileName ? (
        <p className="min-w-0 truncate pr-2 text-sm font-medium">{fileName}</p>
      ) : (
        <span className="sr-only">{srLabel}</span>
      )}
      <div
        className={cn(
          "ml-auto flex min-w-0 flex-wrap items-center justify-end gap-1",
          onClose && "pr-10",
        )}
      >
        {children}
      </div>
      {onClose ? (
        <div className="absolute top-0 right-3 flex h-12 items-center">
          <ViewerToolbarIconButton
            label="Close preview"
            icon={<X className="size-4" />}
            onClick={onClose}
          />
        </div>
      ) : null}
    </div>
  );
}
