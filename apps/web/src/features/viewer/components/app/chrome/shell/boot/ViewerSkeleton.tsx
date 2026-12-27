"use client";

import { useLingui } from "@lingui/react/macro";

import { SheetSkeleton } from "@hvelv/ui/components/sheetSkeleton";
import { Skeleton } from "@hvelv/ui/components/skeleton";
import { cn } from "@hvelv/ui/lib/utils";

import type { ViewerKind } from "@/features/viewer/components/app/chrome/nav/viewerKind";

function DocSkeleton({ className }: { className?: string | undefined }) {
  const { t } = useLingui();
  return (
    <div
      aria-busy="true"
      aria-label={t`Loading document`}
      className={cn(
        "flex h-full min-h-0 flex-1 items-center justify-center overflow-hidden [content-visibility:auto]",
        className,
      )}
    >
      <div className="flex w-full max-w-4xl flex-col items-center gap-4 p-6">
        <Skeleton className="aspect-8.5/11 w-full max-w-2xl" />
      </div>
    </div>
  );
}

function NotionSkeleton({ className }: { className?: string | undefined }) {
  const { t } = useLingui();
  return (
    <div
      aria-busy="true"
      aria-label={t`Loading page`}
      className={cn(
        "flex h-full min-h-0 flex-1 justify-center overflow-hidden [content-visibility:auto]",
        className,
      )}
    >
      <div className="flex w-full max-w-3xl flex-col gap-3 px-6 pt-10 pb-8">
        <Skeleton className="h-9 w-[min(100%,20rem)]" />
        <Skeleton className="mt-2 h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-[88%]" />
        <Skeleton className="mt-4 aspect-video w-full rounded-lg" />
        <Skeleton className="mt-2 h-4 w-full" />
        <Skeleton className="h-4 w-[92%]" />
        <Skeleton className="h-4 w-[70%]" />
      </div>
    </div>
  );
}

function LinkSkeleton({ className }: { className?: string | undefined }) {
  const { t } = useLingui();
  return (
    <div
      aria-busy="true"
      aria-label={t`Loading link`}
      className={cn(
        "bg-muted/20 flex h-full min-h-0 flex-1 items-center justify-center overflow-hidden p-4 [content-visibility:auto] sm:p-6",
        className,
      )}
    >
      <div className="w-full max-w-[420px]">
        <div className="bg-card border-border/70 rounded-xl border p-5 shadow-sm sm:p-6">
          <div className="flex items-start gap-3.5">
            <Skeleton className="size-11 shrink-0 rounded-lg" />
            <div className="flex-1 space-y-2 pt-1">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-24" />
            </div>
          </div>
          <Skeleton className="mt-4 h-9 w-full rounded-lg" />
          <Skeleton className="mt-4 h-10 w-full rounded-md" />
          <Skeleton className="mx-auto mt-3 h-3 w-24" />
        </div>
      </div>
    </div>
  );
}

function VideoSkeleton({ className }: { className?: string | undefined }) {
  const { t } = useLingui();
  return (
    <div
      aria-busy="true"
      aria-label={t`Loading video`}
      className={cn(
        "flex h-full min-h-0 flex-1 items-center justify-center overflow-hidden p-6 [content-visibility:auto]",
        className,
      )}
    >
      <div className="relative w-full max-w-3xl">
        <Skeleton className="aspect-video w-full rounded-lg" />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <Skeleton className="size-14 rounded-full" />
        </div>
      </div>
    </div>
  );
}

function ImageSkeleton({ className }: { className?: string | undefined }) {
  const { t } = useLingui();
  return (
    <div
      aria-busy="true"
      aria-label={t`Loading image`}
      className={cn(
        "flex h-full min-h-0 flex-1 items-center justify-center overflow-hidden p-6 [content-visibility:auto]",
        className,
      )}
    >
      <Skeleton className="aspect-square w-full max-w-2xl rounded-lg md:aspect-4/3" />
    </div>
  );
}

function AudioSkeleton({ className }: { className?: string | undefined }) {
  const { t } = useLingui();
  return (
    <div
      aria-busy="true"
      aria-label={t`Loading audio`}
      className={cn(
        "flex h-full min-h-0 flex-1 items-center justify-center overflow-hidden p-6 [content-visibility:auto]",
        className,
      )}
    >
      <div className="flex w-full max-w-2xl flex-col items-center gap-4">
        <Skeleton className="h-24 w-full rounded-full" />
        <div className="flex w-full items-center justify-center gap-3">
          <Skeleton className="size-10 rounded-full" />
          <Skeleton className="h-2 w-48 rounded-full" />
        </div>
      </div>
    </div>
  );
}

function CadSkeleton({ className }: { className?: string | undefined }) {
  const { t } = useLingui();
  return (
    <div
      aria-busy="true"
      aria-label={t`Loading drawing`}
      className={cn(
        "bg-muted/15 relative flex h-full min-h-0 flex-1 flex-col overflow-hidden [content-visibility:auto]",
        className,
      )}
    >
      <div className="border-border/40 absolute top-4 left-4 z-10 flex gap-2">
        <Skeleton className="size-8 rounded-md" />
        <Skeleton className="size-8 rounded-md" />
        <Skeleton className="h-8 w-24 rounded-md" />
      </div>
      <Skeleton className="absolute inset-4 rounded-md" />
    </div>
  );
}

function DownloadSkeleton({ className }: { className?: string | undefined }) {
  const { t } = useLingui();
  return (
    <div
      aria-busy="true"
      aria-label={t`Loading file`}
      className={cn(
        "flex h-full min-h-0 flex-1 items-center justify-center p-6 [content-visibility:auto]",
        className,
      )}
    >
      <div className="flex flex-col items-center gap-4">
        <Skeleton className="h-16 w-16 rounded-md" />
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-9 w-32 rounded-lg" />
      </div>
    </div>
  );
}

export function ViewerSkeleton({
  kind,
  className,
}: {
  kind: ViewerKind | null;
  className?: string | undefined;
}) {
  switch (kind) {
    case "sheet":
      return <SheetSkeleton className={className} />;
    case "video":
      return <VideoSkeleton className={className} />;
    case "image":
      return <ImageSkeleton className={className} />;
    case "audio":
      return <AudioSkeleton className={className} />;
    case "cad":
      return <CadSkeleton className={className} />;
    case "download_only":
      return <DownloadSkeleton className={className} />;
    case "notion":
      return <NotionSkeleton className={className} />;
    case "link":
      return <LinkSkeleton className={className} />;
    case "pdf":
    case null:
    default:
      return <DocSkeleton className={className} />;
  }
}
