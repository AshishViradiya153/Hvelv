"use client";

import { useEffect, useRef, useState } from "react";

import { formatRelativeTime } from "@hvelv/shared/lib/format";
import { dateTimeFormat } from "@hvelv/shared/lib/intlDateTimeFormat";

import { useDateTimeContext } from "../context/datetimeContext";
import { cn, copyToClipboard } from "../lib/utils";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "./hoverCard";
import {
  DEFAULT_TIMESTAMP_FORMAT,
  formatTimestampLocal,
  formatUtc,
  parseUtcToDate,
  type Timestamp,
} from "./timestampFormatters";

const timestampUtcFormatter = ({
  utcTimestamp,
  format: pattern = DEFAULT_TIMESTAMP_FORMAT,
}: Timestamp) => {
  return formatUtc(parseUtcToDate(utcTimestamp), pattern);
};

function zonedTimeFormatter(
  utcTimestamp: string | number,
  timeZone: string,
): string {
  const date = parseUtcToDate(utcTimestamp);
  return dateTimeFormat("en-US", {
    timeZone,
    day: "2-digit",
    month: "short",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
}

function timestampRelativeFormatter({
  utcTimestamp,
  timeZone,
}: Timestamp & { timeZone?: string | undefined }): string {
  return formatRelativeTime(parseUtcToDate(utcTimestamp), { timeZone });
}

function TimestampInfoRow({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState(false);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (resetTimerRef.current !== null) {
        clearTimeout(resetTimerRef.current);
      }
    },
    [],
  );

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        copyToClipboard(text, () => {
          setCopied(true);
          if (resetTimerRef.current !== null) {
            clearTimeout(resetTimerRef.current);
          }
          resetTimerRef.current = setTimeout(() => setCopied(false), 1000);
        });
      }}
      aria-label={copied ? "Copied!" : undefined}
      className={cn(
        "relative flex w-full cursor-pointer items-center gap-x-2 px-2 py-1.5 text-left transition-colors",
        "hover:bg-muted/80 focus-visible:bg-muted/80 focus-visible:ring-ring/60 focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset",
        "border-border border-b border-dashed last:border-b-0",
        copied && "bg-muted",
      )}
    >
      <span className="text-muted-foreground shrink-0 text-xs">{label}</span>
      <span className="text-foreground min-w-0 flex-1 truncate text-right text-xs">
        {copied ? (
          <span className="text-primary font-medium" role="status">
            Copied!
          </span>
        ) : (
          text
        )}
      </span>
    </button>
  );
}

/** `utcTimestamp`: ISO string or 16-digit unix micros. `format`: date-fns tokens. */
export const TimestampInfo = ({
  utcTimestamp,
  className,
  displayAs = "local",
  format = DEFAULT_TIMESTAMP_FORMAT,
  labelFormat = DEFAULT_TIMESTAMP_FORMAT,
  label,
  underline = true,
}: {
  className?: string | undefined;
  utcTimestamp: string | number;
  displayAs?: "local" | "utc" | undefined;
  format?: string | undefined;
  labelFormat?: string | undefined;
  label?: React.ReactNode | undefined;
  underline?: boolean | undefined;
}) => {
  const { timeZone: preferredTimeZone } = useDateTimeContext();
  const local = formatTimestampLocal({ utcTimestamp, format });
  const utc = timestampUtcFormatter({ utcTimestamp, format });
  const relative = timestampRelativeFormatter({
    utcTimestamp,
    timeZone: preferredTimeZone,
  });
  const preferred =
    preferredTimeZone != null
      ? zonedTimeFormatter(utcTimestamp, preferredTimeZone)
      : null;
  const browserTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const zonedLabel = preferredTimeZone ?? browserTimezone;
  const zonedValue = preferred ?? local;

  return (
    <HoverCard>
      <HoverCardTrigger asChild>
        <button
          type="button"
          className={cn(
            "group font-inherit inline cursor-pointer bg-transparent p-0 text-xs",
            "text-muted-foreground hover:text-foreground dark:text-muted-foreground dark:hover:text-foreground",
            "focus-visible:ring-ring/60 focus-visible:ring-2 focus-visible:outline-none",
            "rounded-sm transition-[color,border-color] duration-150",
            className,
          )}
        >
          <span
            className={cn(
              underline && [
                "border-muted-foreground/60 group-hover:border-muted-foreground border-b border-dashed",
                "dark:border-muted-foreground/50 dark:group-hover:border-muted-foreground",
                "transition-[color,border-color] duration-150",
              ],
            )}
          >
            {label
              ? label
              : displayAs === "local"
                ? preferredTimeZone != null
                  ? zonedTimeFormatter(utcTimestamp, preferredTimeZone)
                  : formatTimestampLocal({
                      utcTimestamp,
                      format: labelFormat,
                    })
                : timestampUtcFormatter({ utcTimestamp, format: labelFormat })}
          </span>
        </button>
      </HoverCardTrigger>
      <HoverCardContent
        align="center"
        side="right"
        sideOffset={8}
        aria-label="Timestamp details"
        onPointerDown={(event) => event.stopPropagation()}
        className={cn(
          "w-max max-w-[min(20rem,90vw)] min-w-52 overflow-hidden p-0 font-mono",
          "bg-popover text-popover-foreground border-border border shadow-md",
        )}
      >
        <div className="py-1">
          <TimestampInfoRow label="UTC" text={utc} />
          <TimestampInfoRow label={zonedLabel} text={zonedValue} />
          <TimestampInfoRow label="Relative" text={relative} />
          <TimestampInfoRow label="Timestamp" text={String(utcTimestamp)} />
        </div>
      </HoverCardContent>
    </HoverCard>
  );
};
