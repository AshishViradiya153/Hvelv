"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@hvelv/ui/components/collapsible";
import { TableSectionHeader } from "@hvelv/ui/components/dataTable/sectionHeader";
import { Hitbox } from "@hvelv/ui/components/hitbox";
import { ChevronDown, ChevronRight } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

interface InviteSectionProps {
  title: React.ReactNode;
  description?: React.ReactNode | undefined;
  count?: number | undefined;
  defaultOpen?: boolean | undefined;
  actions?: React.ReactNode | undefined;
  icon?:
    | React.ComponentType<{
        className?: string | undefined;
        size?: number | undefined;
      }>
    | undefined;
  variant?: "embedded" | "page" | undefined;
  children: React.ReactNode;
}

export function InviteCollapsibleSection({
  title,
  description,
  count,
  defaultOpen = true,
  actions,
  icon,
  variant = "embedded",
  children,
}: InviteSectionProps) {
  const { t } = useLingui();
  const [open, setOpen] = React.useState(defaultOpen);
  const toggleLabel = open ? t`Collapse section` : t`Expand section`;
  const sectionClassName =
    "border-border bg-background overflow-hidden rounded-lg border shadow-xs";
  const contentClassName = "border-border border-t px-4 py-3";

  if (variant === "page") {
    return (
      <section className="space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <TableSectionHeader
              icon={icon}
              title={title}
              count={count}
              className="mb-0"
            />
            {description ? (
              <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
                {description}
              </p>
            ) : null}
          </div>
          {actions ? <div className="shrink-0">{actions}</div> : null}
        </div>
        {children}
      </section>
    );
  }

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className={sectionClassName}
    >
      <div
        className={cn(
          "flex items-start gap-2 px-3 py-3.5 transition-colors",
          open ? "bg-muted/20" : "hover:bg-muted/30",
        )}
      >
        <CollapsibleTrigger asChild>
          <Hitbox size="sm" radius="full">
            <button
              type="button"
              className="text-muted-foreground hover:text-foreground hover:bg-muted/60 inline-flex size-7 shrink-0 items-center justify-center rounded-full transition-colors"
              aria-expanded={open}
              aria-label={toggleLabel}
            >
              {open ? (
                <ChevronDown className="size-4" aria-hidden />
              ) : (
                <ChevronRight className="size-4" aria-hidden />
              )}
            </button>
          </Hitbox>
        </CollapsibleTrigger>

        <button
          type="button"
          className="min-w-0 flex-1 text-left"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-foreground text-sm font-medium">{title}</span>
            {count != null ? (
              <Badge
                variant="secondary"
                className="h-5 min-w-5 px-1.5 text-xs font-normal tabular-nums"
              >
                {count}
              </Badge>
            ) : null}
          </div>
          {description ? (
            <p className="text-muted-foreground text-xs leading-relaxed">
              {description}
            </p>
          ) : null}
        </button>
        {actions ? (
          <div
            role="presentation"
            className="shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            {actions}
          </div>
        ) : null}
      </div>

      <CollapsibleContent>
        <div className={contentClassName}>{children}</div>
      </CollapsibleContent>
    </Collapsible>
  );
}
