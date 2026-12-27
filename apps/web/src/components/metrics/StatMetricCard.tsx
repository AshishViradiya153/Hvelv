"use client";

import type { ReactNode } from "react";
import Link from "next/link";

import {
  BarChart3,
  CalendarClock,
  Clock,
  Download,
  Eye,
  FileText,
  Gauge,
  Mail,
  Upload,
  Users,
} from "@hvelv/ui/components/icons";
import { InfoIcon } from "@hvelv/ui/components/infoIcon";
import { Skeleton } from "@hvelv/ui/components/skeleton";
import { cn } from "@hvelv/ui/lib/utils";

export type StatMetricKind =
  | "views"
  | "visitors"
  | "invitations"
  | "created"
  | "expires"
  | "completion"
  | "duration"
  | "totalTime"
  | "downloads"
  | "documents"
  | "uploads";

const METRIC_ICONS: Record<StatMetricKind, ReactNode> = {
  views: <Eye className="size-4" aria-hidden />,
  visitors: <Users className="size-4" aria-hidden />,
  invitations: <Mail className="size-4" aria-hidden />,
  created: <Clock className="size-4" aria-hidden />,
  expires: <CalendarClock className="size-4" aria-hidden />,
  completion: <Gauge className="size-4" aria-hidden />,
  duration: <Clock className="size-4" aria-hidden />,
  totalTime: <BarChart3 className="size-4" aria-hidden />,
  downloads: <Download className="size-4" aria-hidden />,
  documents: <FileText className="size-4" aria-hidden />,
  uploads: <Upload className="size-4" aria-hidden />,
};

export function StatMetricGrid({
  children,
  className,
  gridClassName,
}: {
  children: ReactNode;
  className?: string | undefined;
  gridClassName?: string | undefined;
}) {
  return (
    <div
      className={cn(
        "border-border overflow-hidden rounded-md border",
        className,
      )}
    >
      <div
        className={cn(
          "bg-border grid grid-cols-2 gap-px lg:grid-cols-4",
          gridClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}

export function StatMetricCard({
  kind,
  label,
  value,
  href,
  muted = false,
  tooltip,
  isLoading = false,
}: {
  kind: StatMetricKind;
  label: string;
  value?: ReactNode | undefined;
  href?: string | undefined;
  muted?: boolean | undefined;
  tooltip?: string | undefined;
  isLoading?: boolean | undefined;
}) {
  const clickable = Boolean(href) && !isLoading;
  const className = cn(
    "group/p bg-background relative flex h-full min-w-0 flex-col gap-2.5 overflow-hidden p-4 transition-colors",
    clickable &&
      "hover:bg-muted/50 focus-visible:bg-muted/50 outline-none focus-visible:ring-2 focus-visible:ring-inset",
  );

  const content = (
    <>
      <MetricDecor kind={kind} interactive={clickable} />
      <div className="relative flex items-center">
        <span
          className={cn(
            "bg-background border-foreground/[0.1] text-foreground/70 flex size-8 items-center justify-center border transition-colors",
            clickable &&
              "group-hover/p:border-foreground/25 group-hover/p:text-foreground",
            muted && "text-foreground/50",
          )}
        >
          {METRIC_ICONS[kind]}
        </span>
      </div>
      <div className="relative flex min-w-0 flex-col gap-0.5">
        <span
          className={cn(
            "text-foreground/90 flex min-w-0 items-center gap-1 text-xs font-medium",
            clickable && "group-hover/p:text-foreground transition-colors",
          )}
        >
          <span className="min-w-0 truncate">{label}</span>
          {tooltip ? (
            <InfoIcon
              content={tooltip}
              size={14}
              className="text-foreground/45 shrink-0"
            />
          ) : null}
        </span>
        {isLoading ? (
          <Skeleton className="h-7 w-16 max-w-full" />
        ) : (
          <span
            className={cn(
              "text-foreground/55 dark:text-foreground/45 text-xl leading-relaxed tabular-nums",
              muted && "text-foreground/40",
            )}
          >
            {value}
          </span>
        )}
      </div>
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        className={cn(className, isLoading && "cursor-not-allowed")}
        aria-disabled={isLoading || undefined}
        aria-busy={isLoading || undefined}
        tabIndex={isLoading ? -1 : undefined}
        onClick={(event) => {
          if (isLoading) event.preventDefault();
        }}
      >
        {content}
      </Link>
    );
  }
  return (
    <div className={className} aria-busy={isLoading || undefined}>
      {content}
    </div>
  );
}

const DECOR_CLASS =
  "pointer-events-none absolute top-3 right-3 text-foreground/30";

function MetricDecor({
  kind,
  interactive,
}: {
  kind: StatMetricKind;
  interactive: boolean;
}) {
  return (
    <svg
      width="64"
      height="34"
      viewBox="0 0 64 34"
      fill="none"
      className={cn(
        DECOR_CLASS,
        interactive &&
          "group-hover/p:text-foreground/60 transition-colors duration-200",
      )}
      aria-hidden
    >
      {kind === "views" ? <ViewsDecorPaths /> : null}
      {kind === "visitors" ? <VisitorsDecorPaths /> : null}
      {kind === "invitations" ? <InvitationsDecorPaths /> : null}
      {kind === "created" || kind === "duration" ? <ClockDecorPaths /> : null}
      {kind === "expires" ? <ExpiresDecorPaths /> : null}
      {kind === "completion" ? <CompletionDecorPaths /> : null}
      {kind === "totalTime" ? <TotalTimeDecorPaths /> : null}
      {kind === "downloads" ? <DownloadsDecorPaths /> : null}
      {kind === "documents" ? <DocumentsDecorPaths /> : null}
      {kind === "uploads" ? <UploadsDecorPaths /> : null}
    </svg>
  );
}

function ViewsDecorPaths() {
  return (
    <>
      <path
        d="M2 14 C 8 2, 14 2, 18 14 S 28 26, 34 14 S 48 2, 54 14 S 62 20, 62 20"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M4 26 C 10 22, 20 28, 28 24 S 44 28, 52 24"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="round"
        opacity="0.7"
      />
    </>
  );
}

function VisitorsDecorPaths() {
  return (
    <>
      <circle cx="22" cy="12" r="6" stroke="currentColor" strokeWidth="1.3" />
      <path
        d="M10 30 C 12 22, 32 22, 34 30"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <circle
        cx="42"
        cy="13"
        r="5"
        stroke="currentColor"
        strokeWidth="1.2"
        opacity="0.65"
      />
      <path
        d="M33 30 C 35 24, 50 24, 52 30"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.65"
      />
    </>
  );
}

function InvitationsDecorPaths() {
  return (
    <>
      <rect
        x="4"
        y="12"
        width="20"
        height="14"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path
        d="M4 14.5 L14 21 L24 14.5"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M28 20 C 36 12, 44 16, 52 8"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeDasharray="2.2 2.6"
        opacity="0.85"
      />
      <circle cx="54" cy="7" r="1.15" fill="currentColor" opacity="0.8" />
      <circle cx="59" cy="5.5" r="0.85" fill="currentColor" opacity="0.45" />
    </>
  );
}

function ClockDecorPaths() {
  return (
    <>
      <circle
        cx="42"
        cy="17"
        r="12.5"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path
        d="M42 9.5 V17 L48 20"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx="18"
        cy="22"
        r="8"
        stroke="currentColor"
        strokeWidth="1.15"
        opacity="0.55"
      />
      <path
        d="M18 16.5 V22 H22.5"
        stroke="currentColor"
        strokeWidth="1.15"
        strokeLinecap="round"
        opacity="0.55"
      />
    </>
  );
}

function ExpiresDecorPaths() {
  return (
    <>
      <rect
        x="18"
        y="7"
        width="28"
        height="23"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path d="M18 13.5 H46" stroke="currentColor" strokeWidth="1.3" />
      <path
        d="M26 7 V12"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <path
        d="M38 7 V12"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <rect
        x="24"
        y="17"
        width="3.4"
        height="3.4"
        rx="0.4"
        fill="currentColor"
      />
      <rect
        x="30.8"
        y="17"
        width="3.4"
        height="3.4"
        rx="0.4"
        fill="currentColor"
        opacity="0.55"
      />
      <rect
        x="37.6"
        y="17"
        width="3.4"
        height="3.4"
        rx="0.4"
        fill="currentColor"
        opacity="0.28"
      />
      <rect
        x="24"
        y="23"
        width="3.4"
        height="3.4"
        rx="0.4"
        fill="currentColor"
        opacity="0.4"
      />
      <rect
        x="30.8"
        y="23"
        width="3.4"
        height="3.4"
        rx="0.4"
        fill="currentColor"
        opacity="0.18"
      />
    </>
  );
}

function CompletionDecorPaths() {
  return (
    <>
      <circle
        cx="40"
        cy="17"
        r="12.5"
        stroke="currentColor"
        strokeWidth="1.3"
        opacity="0.28"
      />
      <path
        d="M40 4.5 A 12.5 12.5 0 1 1 30.2 24.4"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M40 17 L40 9.5"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <path
        d="M40 17 L47 20"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        opacity="0.7"
      />
      <path
        d="M8 26 H24"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.45"
      />
      <path
        d="M8 21 H18"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.7"
      />
    </>
  );
}

function TotalTimeDecorPaths() {
  return (
    <>
      <path
        d="M8 26 H20 V12 H8 Z"
        stroke="currentColor"
        strokeWidth="1.25"
        opacity="0.45"
      />
      <path d="M24 26 H36 V4 H24 Z" stroke="currentColor" strokeWidth="1.25" />
      <path
        d="M40 26 H52 V16 H40 Z"
        stroke="currentColor"
        strokeWidth="1.25"
        opacity="0.7"
      />
      <path
        d="M6 26 H54"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </>
  );
}

function DownloadsDecorPaths() {
  return (
    <>
      <path
        d="M32 4 V20"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M24 14 L32 22 L40 14"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14 24 V28 H50 V24"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  );
}

function DocumentsDecorPaths() {
  return (
    <>
      <rect
        x="14"
        y="10"
        width="22"
        height="20"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.25"
        opacity="0.5"
      />
      <rect
        x="26"
        y="4"
        width="22"
        height="20"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path
        d="M32 11 H42"
        stroke="currentColor"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      <path
        d="M32 16 H42"
        stroke="currentColor"
        strokeWidth="1.15"
        strokeLinecap="round"
        opacity="0.65"
      />
    </>
  );
}

function UploadsDecorPaths() {
  return (
    <>
      <path
        d="M32 22 V6"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M24 12 L32 4 L40 12"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14 24 V28 H50 V24"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  );
}
