"use client";

import * as React from "react";

import { ExternalLink, Link2, Unlink, X } from "@hvelv/ui/components/icons";

import { getUrlDisplayLabel } from "../lib/promptComposerUrls";
import { cn } from "../lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

function preventEditorBlur(event: React.MouseEvent) {
  event.preventDefault();
  event.stopPropagation();
}

export function PromptComposerLinkPill({
  href,
  onRemove,
  onUnlink,
}: {
  href: string;
  onRemove: () => void;
  onUnlink: () => void;
}) {
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [iconHovered, setIconHovered] = React.useState(false);

  const label = getUrlDisplayLabel(href);

  const handleRemove = React.useCallback(() => {
    onRemove();
    setMenuOpen(false);
  }, [onRemove]);

  const handleOpen = React.useCallback(() => {
    if (href) {
      window.open(href, "_blank", "noopener,noreferrer");
    }
    setMenuOpen(false);
  }, [href]);

  const handleUnlink = React.useCallback(() => {
    onUnlink();
    setMenuOpen(false);
  }, [onUnlink]);

  const handleIconClick = React.useCallback(
    (event: React.MouseEvent) => {
      preventEditorBlur(event);
      if (iconHovered) {
        handleRemove();
        return;
      }
      setMenuOpen(true);
    },
    [handleRemove, iconHovered],
  );

  return (
    <Popover open={menuOpen} onOpenChange={setMenuOpen}>
      <span className="bg-background border-border/70 text-foreground inline-flex max-w-[220px] items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-xs leading-none">
        <PopoverTrigger asChild>
          <button
            type="button"
            className="text-primary min-w-0 truncate text-left hover:underline"
            onMouseDown={preventEditorBlur}
            onClick={(event) => {
              preventEditorBlur(event);
              setMenuOpen(true);
            }}
          >
            {label}
          </button>
        </PopoverTrigger>

        <button
          type="button"
          aria-label={iconHovered ? "Remove link" : "Link options"}
          className={cn(
            "text-muted-foreground hover:text-foreground flex size-4 shrink-0 items-center justify-center rounded transition-colors",
            iconHovered && "text-destructive hover:text-destructive",
          )}
          onMouseDown={preventEditorBlur}
          onMouseEnter={() => setIconHovered(true)}
          onMouseLeave={() => setIconHovered(false)}
          onClick={handleIconClick}
        >
          {iconHovered ? (
            <X className="size-3" />
          ) : (
            <Link2 className="size-3" />
          )}
        </button>
      </span>

      <PopoverContent
        align="start"
        className="w-36 p-1"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <button
          type="button"
          className="hover:bg-muted flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs"
          onMouseDown={preventEditorBlur}
          onClick={(event) => {
            preventEditorBlur(event);
            handleOpen();
          }}
        >
          <ExternalLink className="size-3.5 shrink-0" />
          Open
        </button>
        <button
          type="button"
          className="hover:bg-muted flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs"
          onMouseDown={preventEditorBlur}
          onClick={(event) => {
            preventEditorBlur(event);
            handleUnlink();
          }}
        >
          <Unlink className="size-3.5 shrink-0" />
          Unlink
        </button>
      </PopoverContent>
    </Popover>
  );
}
