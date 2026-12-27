"use client";

import { useLingui } from "@lingui/react/macro";

import { formatRelativeTime } from "@hvelv/shared/lib/format";
import { TimestampInfo } from "@hvelv/ui/components/timestampInfo";

import type { AuditLogEntry } from "@/features/analytics";
import { actionConfig } from "@/features/datarooms/components/room/audit-log/Constants";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";

import { taskActivityContext } from "./taskActivityContext";

interface TaskActivityRowProps {
  entry: AuditLogEntry;
  isLast: boolean;
}

export function TaskActivityRow({ entry, isLast }: TaskActivityRowProps) {
  const { t } = useLingui();
  const timeZone = useResolvedTimezone();
  const config = actionConfig(entry.action, t, entry.metadata);
  const Icon = config?.icon;
  const label = config?.label ?? entry.action;
  const context = taskActivityContext(entry, t);
  const relativeTime = formatRelativeTime(entry.timestamp, { timeZone });
  const actor =
    entry.actorType === "SYSTEM"
      ? t`System`
      : entry.actorType === "API"
        ? "API"
        : entry.actorName || t`Unknown actor`;

  return (
    <li className="relative flex gap-3 [contain-intrinsic-size:auto_3.5rem] [content-visibility:auto]">
      {!isLast ? (
        <span
          aria-hidden
          className="bg-border absolute top-7 bottom-0 left-3 w-px"
        />
      ) : null}

      <span className="bg-muted text-muted-foreground ring-background z-10 flex size-6 shrink-0 items-center justify-center rounded-full ring-4">
        {Icon ? (
          <Icon className="size-3.5" />
        ) : (
          <span className="size-1.5 rounded-full bg-current" />
        )}
      </span>

      <div className="min-w-0 flex-1 pt-0.5 pb-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-foreground truncate text-sm">{label}</p>
          <TimestampInfo
            utcTimestamp={entry.timestamp}
            label={relativeTime}
            className="text-muted-foreground shrink-0 text-xs"
          />
        </div>
        {context ? (
          <div className="text-muted-foreground mt-0.5 text-xs break-words">
            {context}
          </div>
        ) : null}
        <div className="text-muted-foreground mt-0.5 truncate text-xs">
          {actor}
        </div>
      </div>
    </li>
  );
}
