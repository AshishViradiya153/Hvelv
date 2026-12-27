"use client";

import type { ReactNode } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { Download, Eye, EyeOff } from "@hvelv/ui/components/icons";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import { cn } from "@hvelv/ui/lib/utils";

import type { PermEffective } from "@/features/sharing/shared/permissions/permsTypes";

const VIEWER_ACCESS_TOOLTIP_CLASS =
  "max-w-[16rem] px-3 py-2 text-center [&>div]:flex-col [&>div]:items-center [&>div]:gap-1.5 [&>div]:text-center";

type PermViewerAccessProps = {
  effective: PermEffective;
  className?: string | undefined;
};

function AccessChip({
  enabled,
  enabledIcon,
  disabledIcon,
  enabledLabel,
  disabledLabel,
}: {
  enabled: boolean;
  enabledIcon: ReactNode;
  disabledIcon: ReactNode;
  enabledLabel: string;
  disabledLabel: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium",
        enabled
          ? "bg-primary/10 text-primary"
          : "bg-muted text-muted-foreground",
      )}
    >
      {enabled ? enabledIcon : disabledIcon}
      {enabled ? enabledLabel : disabledLabel}
    </span>
  );
}

function useEffectiveAccessSummary(effective: PermEffective) {
  const { t } = useLingui();
  return [
    effective.canView ? t`View` : t`No view`,
    effective.canDownload ? t`Download` : t`No download`,
  ].join(" · ");
}

export function PermViewerAccess({
  effective,
  className,
}: PermViewerAccessProps) {
  const { t } = useLingui();
  const summary = useEffectiveAccessSummary(effective);
  const permSourceLabelText = (() => {
    const source = effective.source;

    switch (source) {
      case "link_permission":
        return t`Link permission for this document`;
      case "group_permission":
        return t`Group permission for this document`;
      case "link_allow_download":
        return t`Link allows download (no link or group permissions set)`;
      case "download_only":
        return t`Download-only document`;
      case "default":
        return t`Default (view only)`;
      default: {
        const _exhaustive: never = source;
        return _exhaustive;
      }
    }
  })();

  const chips = (
    <div className="flex flex-wrap items-center justify-center gap-1.5">
      <AccessChip
        enabled={effective.canView}
        enabledIcon={<Eye className="h-3.5 w-3.5" />}
        disabledIcon={<EyeOff className="h-3.5 w-3.5" />}
        enabledLabel={t`View`}
        disabledLabel={t`No view`}
      />
      <AccessChip
        enabled={effective.canDownload}
        enabledIcon={<Download className="h-3.5 w-3.5" />}
        disabledIcon={<Download className="h-3.5 w-3.5 opacity-50" />}
        enabledLabel={t`Download`}
        disabledLabel={t`No download`}
      />
    </div>
  );

  return (
    <div className={cn("flex w-full justify-center", className)}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={t`Viewer access: ${summary}`}
            className="focus-visible:ring-ring inline-flex max-w-full cursor-default items-center justify-center rounded-md outline-none focus-visible:ring-2"
          >
            {chips}
          </button>
        </TooltipTrigger>
        <TooltipContent
          side="top"
          align="center"
          className={VIEWER_ACCESS_TOOLTIP_CLASS}
        >
          <p className="leading-snug font-medium">
            <Trans>When this link is opened</Trans>
          </p>
          <p className="text-secondary-foreground text-xs font-medium">
            {summary}
          </p>
          <p className="text-muted-foreground text-xs leading-relaxed">
            {permSourceLabelText}
          </p>
        </TooltipContent>
      </Tooltip>
    </div>
  );
}
