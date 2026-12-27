"use client";

import { Button } from "@hvelv/ui/components/button";
import { AlertTriangle, RefreshCcw } from "@hvelv/ui/components/icons";

import { useViewerMessages } from "@/features/viewer/components/app/hooks/data/useViewerMessages";
import { PoweredByBadge } from "@/features/viewer/components/app/view-auth/PoweredByBadge";

export type ViewerErrorKind = "file" | "unexpected";

/** kind="unexpected" is for route error boundaries / React render crashes - never
 *  label those as storage, that masked a real Missing MediaProvider bug. */
export function ViewerFileLoadError(props: {
  kind?: ViewerErrorKind | undefined;
  title?: string | undefined;
  description?: string | undefined;
  showRetry?: boolean | undefined;
  onRetry?: (() => void) | undefined;
}) {
  const messages = useViewerMessages();
  const kind = props.kind ?? "file";
  const title =
    props.title ??
    (kind === "unexpected"
      ? messages.unexpectedErrorTitle
      : messages.fileLoadTitle);
  const description =
    props.description ??
    (kind === "unexpected"
      ? messages.loadContentDescription
      : messages.fileLoadDescription);

  return (
    <div className="bg-muted/30 flex w-full flex-col items-center justify-center gap-3 rounded-md border p-4 text-center">
      <div className="flex items-center gap-2">
        <AlertTriangle className="text-muted-foreground h-4 w-4" />
        <div className="text-sm font-medium">{title}</div>
      </div>
      <div className="text-muted-foreground max-w-[520px] text-xs leading-relaxed">
        {description}
      </div>
      {props.showRetry !== false ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          icon={<RefreshCcw className="h-4 w-4" />}
          onClick={props.onRetry ?? (() => window.location.reload())}
          text={messages.tryAgain}
        />
      ) : null}
    </div>
  );
}

export function ViewerLoadErrorScreen() {
  return (
    <div className="flex min-h-svh flex-col p-4">
      <div className="flex flex-1 items-center justify-center">
        <div className="max-w-[560px]">
          <ViewerFileLoadError />
        </div>
      </div>
      <PoweredByBadge />
    </div>
  );
}
