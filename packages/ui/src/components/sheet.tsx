"use client";

import * as React from "react";
import { Dialog as SheetPrimitive } from "radix-ui";

import { XIcon } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import { useSheetResize } from "../hooks/useSheetResize";
import { DIALOG_PADDING_X, DIALOG_PADDING_Y } from "./dialog";

function Sheet({ ...props }: React.ComponentProps<typeof SheetPrimitive.Root>) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />;
}

function SheetTrigger({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Trigger>) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

function SheetClose({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Close>) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />;
}

function SheetPortal({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Portal>) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />;
}

function SheetOverlay({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Overlay>) {
  return (
    <SheetPrimitive.Overlay
      data-slot="sheet-overlay"
      data-sheet-overlay
      className={cn(
        "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/50",
        className,
      )}
      {...props}
    />
  );
}

function SheetContent({
  className,
  children,
  showCloseButton = true,
  side = "right",
  noDescription,
  overlayClassName,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Content> & {
  side?: "top" | "right" | "bottom" | "left" | undefined;
  showCloseButton?: boolean | undefined;
  noDescription?: boolean | undefined;
  overlayClassName?: string | undefined;
}) {
  return (
    <SheetPortal>
      <SheetOverlay className={overlayClassName} />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        className={cn(
          "bg-background data-[state=open]:animate-in data-[state=closed]:animate-out fixed z-50 flex flex-col gap-4 overflow-hidden rounded-md border shadow-xl transition ease-in-out data-[state=closed]:duration-300 data-[state=open]:duration-500",
          side === "right" &&
            "data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right inset-y-1 right-1 h-[calc(100dvh-8px)] w-3/4 sm:max-w-sm",
          side === "left" &&
            "data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left inset-y-1 left-1 h-[calc(100dvh-8px)] w-3/4 sm:max-w-sm",
          side === "top" &&
            "data-[state=closed]:slide-out-to-top data-[state=open]:slide-in-from-top inset-x-1 top-1 h-auto max-h-[calc(100dvh-8px)] w-[calc(100vw-8px)]",
          side === "bottom" &&
            "data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom inset-x-1 bottom-1 h-auto max-h-[calc(100dvh-8px)] w-[calc(100vw-8px)]",
          className,
        )}
        {...props}
        {...(noDescription ? { "aria-describedby": undefined } : {})}
      >
        {children}
        {showCloseButton ? (
          <SheetPrimitive.Close className="ring-offset-background focus:ring-ring data-[state=open]:bg-secondary absolute top-4 right-4 rounded-xs opacity-70 transition-opacity hover:opacity-100 focus:ring-2 focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none">
            <XIcon className="size-4" />
            <span className="sr-only">Close</span>
          </SheetPrimitive.Close>
        ) : null}
      </SheetPrimitive.Content>
    </SheetPortal>
  );
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("flex flex-col gap-1.5 px-4 py-2", className)}
      {...props}
    />
  );
}

function SheetFooter({
  className,
  ref,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      ref={ref}
      data-slot="sheet-footer"
      className={cn(
        "bg-muted/50 mt-auto flex flex-col-reverse gap-2 border-t",
        DIALOG_PADDING_Y,
        DIALOG_PADDING_X,
        "sm:flex-row sm:justify-end",
        className,
      )}
      {...props}
    />
  );
}
SheetFooter.displayName = "SheetFooter";

function SheetTitle({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Title>) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn("text-foreground font-semibold", className)}
      {...props}
    />
  );
}

function SheetDescription({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Description>) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  );
}

function SheetResizeHandle({
  className,
  label = "Resize panel",
  side = "right",
  width,
  minWidth = 420,
  maxWidth,
  ...props
}: Omit<React.ComponentProps<"div">, "role"> & {
  label?: string | undefined;
  side?: "left" | "right" | undefined;
  width?: number | undefined;
  minWidth?: number | undefined;
  maxWidth?: number | undefined;
}) {
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={width === undefined ? undefined : Math.round(width)}
      aria-valuemin={minWidth}
      aria-valuemax={maxWidth}
      className={cn(
        "group/handle absolute top-0 bottom-0 z-10 flex w-3 -translate-x-1/2 cursor-ew-resize touch-none items-center justify-center select-none",
        "focus-visible:ring-ring/60 focus-visible:ring-2 focus-visible:outline-none",
        side === "right" ? "left-0" : "right-0 translate-x-1/2",
        className,
      )}
      {...props}
    >
      <span
        aria-hidden
        className="bg-border group-hover/handle:bg-primary/40 group-focus-visible/handle:bg-primary group-active/handle:bg-primary h-16 w-1 rounded-full transition-colors"
      />
    </div>
  );
}

type SheetSide = "top" | "right" | "bottom" | "left";

type ResizableSheetContentProps = React.ComponentProps<typeof SheetContent> & {
  resizable?: boolean | undefined;
  storageKey?: string | undefined;
  defaultWidth?: number | undefined;
  minWidth?: number | undefined;
  maxWidth?: number | undefined;
  resizeLabel?: string | undefined;
};

function ResizableSheetContentInner({
  className,
  children,
  side = "right",
  storageKey,
  defaultWidth = 1200,
  minWidth = 420,
  maxWidth,
  resizeLabel = "Resize panel",
  showCloseButton = true,
  style,
  ...props
}: ResizableSheetContentProps & { side: "left" | "right" }) {
  const {
    width,
    contentStyle,
    contentProps,
    handleProps,
    isResizing,
    minWidth: resizeMinWidth,
    maxWidth: resizeMaxWidth,
  } = useSheetResize({
    side,
    storageKey,
    defaultWidth,
    minWidth,
    maxWidth,
  });

  const { onPointerDownOutside, onInteractOutside, ...restProps } =
    props as React.ComponentProps<typeof SheetContent> & {
      onPointerDownOutside?:
        ((event: { preventDefault: () => void }) => void) | undefined;
      onInteractOutside?:
        ((event: { preventDefault: () => void }) => void) | undefined;
    };
  const composedContentProps = {
    onPointerDownOutside: (event: { preventDefault: () => void }) => {
      onPointerDownOutside?.(event);
      contentProps.onPointerDownOutside(event);
    },
    onInteractOutside: (event: { preventDefault: () => void }) => {
      onInteractOutside?.(event);
      contentProps.onInteractOutside(event);
    },
  };

  return (
    <SheetContent
      side={side}
      showCloseButton={showCloseButton}
      className={cn(className, isResizing && "select-none")}
      style={{ ...contentStyle, ...style }}
      {...restProps}
      {...composedContentProps}
    >
      <SheetResizeHandle
        side={side}
        label={resizeLabel}
        width={width}
        minWidth={resizeMinWidth}
        maxWidth={resizeMaxWidth}
        {...handleProps}
      />
      {children}
    </SheetContent>
  );
}

function ResizableSheetContent({
  side = "right",
  resizable,
  storageKey,
  defaultWidth,
  minWidth,
  maxWidth,
  resizeLabel,
  ...props
}: ResizableSheetContentProps) {
  const canResize = resizable ?? (side === "left" || side === "right");

  if (!canResize || side === "top" || side === "bottom") {
    return <SheetContent side={side} {...props} />;
  }

  return (
    <ResizableSheetContentInner
      side={side}
      storageKey={storageKey}
      defaultWidth={defaultWidth}
      minWidth={minWidth}
      maxWidth={maxWidth}
      resizeLabel={resizeLabel}
      {...props}
    />
  );
}

export {
  Sheet,
  SheetClose,
  SheetContent,
  ResizableSheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetResizeHandle,
  SheetTitle,
  SheetTrigger,
};
export type { ResizableSheetContentProps, SheetSide };
