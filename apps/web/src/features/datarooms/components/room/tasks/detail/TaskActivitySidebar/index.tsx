"use client";

import { useMemo } from "react";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { formatInTimeZone } from "date-fns-tz";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { Button } from "@hvelv/ui/components/button";
import { History, RefreshCw } from "@hvelv/ui/components/icons";
import {
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@hvelv/ui/components/sheet";
import { Skeleton } from "@hvelv/ui/components/skeleton";
import { cn } from "@hvelv/ui/lib/utils";

import type { AuditLogEntry } from "@/features/analytics";
import { useTaskActivity } from "@/features/datarooms/hooks/tasks/useTaskActivity";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { requestErrorMessage } from "@/lib/api/clientErrors";

import { TaskActivityRow } from "./TaskActivityRow";

interface TaskActivitySidebarProps {
  taskId: string;
  dataroomId: string;
  organizationSlug: string;
  since?: string | undefined;
}

type ActivityGroup = {
  key: string;
  label: string;
  entries: AuditLogEntry[];
};

/** Calendar day before a `yyyy-MM-dd` key; UTC arithmetic is DST-free. */
function previousDayKey(dayKey: string): string {
  const date = new Date(`${dayKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

function groupByDay(
  entries: AuditLogEntry[],
  timeZone: string,
  translate: MsgTr,
): ActivityGroup[] {
  const todayKey = formatInTimeZone(Date.now(), timeZone, "yyyy-MM-dd");
  const yesterdayKey = previousDayKey(todayKey);
  const dayLabel = new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone,
  });

  const groups: ActivityGroup[] = [];
  for (const entry of entries) {
    const key = formatInTimeZone(entry.timestamp, timeZone, "yyyy-MM-dd");
    const last = groups.at(-1);
    if (last?.key === key) {
      last.entries.push(entry);
      continue;
    }
    const label =
      key === todayKey
        ? translate(msg`Today`)
        : key === yesterdayKey
          ? translate(msg`Yesterday`)
          : dayLabel.format(new Date(entry.timestamp));
    groups.push({ key, label, entries: [entry] });
  }
  return groups;
}

export function TaskActivitySidebar({
  taskId,
  dataroomId,
  organizationSlug,
  since,
}: TaskActivitySidebarProps) {
  const { t } = useLingui();
  const timeZone = useResolvedTimezone();
  const { entries, isLoading, isFetching, error, refetch } = useTaskActivity({
    taskId,
    dataroomId,
    organizationSlug,
    since,
  });

  const groups = useMemo(
    () => groupByDay(entries, timeZone, t),
    [entries, timeZone, t],
  );
  const lastEntryId = entries.at(-1)?.id;

  return (
    <>
      <SheetHeader className="flex flex-row items-center justify-between gap-2 pr-14">
        <div className="flex min-w-0 items-center gap-2">
          <History className="text-muted-foreground size-4 shrink-0" />
          <SheetTitle>{t`Activity`}</SheetTitle>
          {entries.length > 0 ? (
            <span className="text-muted-foreground text-xs">
              {entries.length}
            </span>
          ) : null}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-7 shrink-0"
          aria-label={t`Refresh activity`}
          tooltip={t`Refresh`}
          disabled={isFetching}
          onClick={refetch}
          icon={
            <RefreshCw
              className={cn("size-3.5", isFetching && "animate-spin")}
            />
          }
        />
        <SheetDescription className="sr-only">
          {t`Audit history for this task`}
        </SheetDescription>
      </SheetHeader>

      <div
        aria-busy={isFetching}
        className="min-h-0 flex-1 overflow-y-auto px-4 pb-4"
      >
        {error ? (
          <div
            role="alert"
            className="flex h-full flex-col items-center justify-center gap-2 text-center"
          >
            <p className="text-muted-foreground text-sm">
              {requestErrorMessage(error, t`Failed to load activity`)}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              text={t`Retry`}
              onClick={refetch}
            />
          </div>
        ) : isLoading ? (
          <div className="space-y-4 py-3">
            <span role="status" className="sr-only">
              {t`Loading activity`}
            </span>
            <div aria-hidden className="space-y-4">
              {[0, 1, 2, 3].map((index) => (
                <div key={index} className="flex gap-3">
                  <Skeleton className="size-6 rounded-full" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3.5 w-1/3" />
                    <Skeleton className="h-3 w-2/3" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : entries.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-1 py-8 text-center">
            <History className="text-muted-foreground/60 size-6" />
            <p className="text-sm font-medium">{t`No activity yet`}</p>
            <p className="text-muted-foreground max-w-64 text-xs">
              {t`Changes, comments, and viewer actions on this task will appear here.`}
            </p>
          </div>
        ) : (
          <div>
            {groups.map((group) => (
              <div key={group.key}>
                <div className="bg-background/95 sticky top-0 z-20 -mx-4 px-4 py-1 backdrop-blur">
                  <h3 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                    {group.label}
                  </h3>
                </div>
                <ol className="pt-2">
                  {group.entries.map((entry) => (
                    <TaskActivityRow
                      key={entry.id}
                      entry={entry}
                      isLast={entry.id === lastEntryId}
                    />
                  ))}
                </ol>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
