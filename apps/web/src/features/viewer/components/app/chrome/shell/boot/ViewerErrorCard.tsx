"use client";

import { cn } from "@hvelv/ui/lib/utils";

import {
  ViewerFileLoadError,
  type ViewerErrorKind,
} from "@/features/viewer/components/app/chrome/shell/boot/ViewerFileLoadError";

/** Centered load-error card for in-viewer surfaces; layout tweaks for the
 *  surrounding flex parent belong on the call site via className. */
export function ViewerErrorCard({
  className,
  kind,
  title,
  description,
  showRetry,
  onRetry,
}: {
  className?: string | undefined;
  kind?: ViewerErrorKind | undefined;
  title?: string | undefined;
  description?: string | undefined;
  showRetry?: boolean | undefined;
  onRetry?: (() => void) | undefined;
}) {
  return (
    <div
      className={cn("flex h-full items-center justify-center p-6", className)}
    >
      <div className="max-w-[560px]">
        <ViewerFileLoadError
          kind={kind}
          title={title}
          description={description}
          showRetry={showRetry}
          onRetry={onRetry}
        />
      </div>
    </div>
  );
}
