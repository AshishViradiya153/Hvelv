"use client";

import type { ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { PanelLeft } from "@hvelv/ui/components/icons";
import {
  ResizableSheetContent,
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@hvelv/ui/components/sheet";

export function TreeBtn({ onClick }: { onClick: () => void }) {
  const { t } = useLingui();

  return (
    <Button
      type="button"
      variant="secondary"
      size="icon"
      className="shrink-0"
      aria-label={t`Open folder tree`}
      tooltip={t`Folders`}
      icon={<PanelLeft className="h-4 w-4" />}
      onClick={onClick}
    />
  );
}

export function TreeSheet({
  open,
  onOpenChange,
  tree,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tree: ReactNode;
}) {
  const { t } = useLingui();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <ResizableSheetContent
        side="left"
        storageKey="content-folder-sheet-width"
        defaultWidth={320}
        minWidth={280}
        className="gap-0 p-0"
      >
        <SheetHeader className="sr-only">
          <SheetTitle>{t`Folders`}</SheetTitle>
          <SheetDescription>{t`Browse folders and documents`}</SheetDescription>
        </SheetHeader>
        <div className="bg-sidebar text-sidebar-foreground flex h-full w-full flex-col overflow-hidden">
          <div className="border-sidebar-border border-b px-4 py-3">
            <div className="text-foreground text-sm font-medium">
              {t`Folders`}
            </div>
            <div className="text-muted-foreground text-xs">
              {t`Browse folders`}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-2">{tree}</div>
        </div>
      </ResizableSheetContent>
    </Sheet>
  );
}
