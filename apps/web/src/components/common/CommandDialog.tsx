"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";

import { Command } from "@hvelv/ui/components/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { cn } from "@hvelv/ui/lib/utils";

type CommandDialogProps = React.ComponentProps<typeof Dialog> & {
  title?: string | undefined;
  description?: string | undefined;
  className?: string | undefined;
  showCloseButton?: boolean | undefined;
  dialogOverlayProps?:
    | React.ComponentPropsWithoutRef<typeof DialogContent>["dialogOverlayProps"]
    | undefined;
  container?: HTMLElement | undefined;
};

export function CommandDialog({
  title,
  description,
  children,
  className,
  showCloseButton = true,
  dialogOverlayProps,
  container,
  ...props
}: CommandDialogProps) {
  const { t } = useLingui();
  const resolvedTitle = title ?? t`Command Palette`;
  const resolvedDescription = description ?? t`Search for a command to run...`;
  return (
    <Dialog {...props}>
      <DialogHeader className="sr-only">
        <DialogTitle>{resolvedTitle}</DialogTitle>
        <DialogDescription>{resolvedDescription}</DialogDescription>
      </DialogHeader>
      <DialogContent
        className={cn("overflow-hidden p-0", className)}
        hideClose={!showCloseButton}
        dialogOverlayProps={dialogOverlayProps}
        container={container}
      >
        <Command className="**:[[cmdk-group-heading]]:text-muted-foreground **:data-[slot=command-input-wrapper]:h-12 [&_[cmdk-group]:not([hidden])_~[cmdk-group]]:pt-0 [&_[cmdk-input-wrapper]_svg]:h-5 [&_[cmdk-input-wrapper]_svg]:w-5 [&_[cmdk-item]_svg]:h-5 [&_[cmdk-item]_svg]:w-5 **:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group]]:px-2 **:[[cmdk-input]]:h-12 **:[[cmdk-item]]:px-2 **:[[cmdk-item]]:py-1">
          {children}
        </Command>
      </DialogContent>
    </Dialog>
  );
}
