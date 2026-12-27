"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import { Button } from "@hvelv/ui/components/button";
import { Play } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import { VIEWER_IDLE_THRESHOLD_MS } from "@/lib/tracking/viewerIdle";
import { formatDuration } from "@/lib/utils/text/format";

interface AwayPosterProps {
  isVisible: boolean;
  inactivityThreshold?: number | undefined;
  inactiveSince?: number | null | undefined;
  onDismiss?: (() => void) | undefined;
  className?: string | undefined;
}

export function AwayPoster({
  isVisible,
  inactivityThreshold = VIEWER_IDLE_THRESHOLD_MS,
  inactiveSince,
  onDismiss,
  className,
}: AwayPosterProps) {
  const { t } = useLingui();
  const [now, setNow] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  // Reset the clock synchronously when the poster shows/hides.
  const posterActive = Boolean(isVisible && inactiveSince);
  const [prevPosterActive, setPrevPosterActive] = useState(posterActive);
  if (posterActive !== prevPosterActive) {
    setPrevPosterActive(posterActive);
    setNow(posterActive ? Date.now() : null);
  }

  useEffect(() => {
    if (!isVisible || !inactiveSince) {
      return;
    }
    const interval = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [isVisible, inactiveSince]);

  useEffect(() => {
    if (isVisible) {
      dialogRef.current?.focus({ preventScroll: true });
    }
  }, [isVisible]);

  useEffect(() => {
    if (!isVisible || !onDismiss) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onDismiss();
      }
    };
    document.addEventListener("keydown", onKeyDown, { capture: true });
    return () =>
      document.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [isVisible, onDismiss]);

  const totalInactiveMs = useMemo(() => {
    if (!isVisible || !inactiveSince || now == null) return inactivityThreshold;
    return inactivityThreshold + Math.max(0, now - inactiveSince);
  }, [isVisible, inactiveSince, now, inactivityThreshold]);

  const inactiveDuration = formatDuration(totalInactiveMs);

  if (!isVisible) return null;

  return (
    <>
      <div
        className="bg-foreground/50 fixed inset-0 z-99998 backdrop-blur-sm"
        aria-hidden="true"
      />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="false"
        aria-labelledby="away-poster-title"
        aria-describedby="away-poster-description"
        tabIndex={-1}
        className={cn(
          "border-border bg-background fixed right-4 bottom-4 left-4 z-99999 w-full max-w-md rounded-md border p-4 shadow-lg outline-none sm:right-auto sm:bottom-6 sm:left-6 sm:w-auto sm:max-w-lg",
          className,
        )}
      >
        <p id="away-poster-description" className="sr-only">
          <Trans>
            Your session was paused due to inactivity. Click continue or move
            your mouse to resume.
          </Trans>
        </p>

        <div className="space-y-5">
          <div className="flex items-center gap-2">
            <Badge
              variant="outline"
              className="border-caution/50 bg-caution/15 text-caution"
            >
              <Trans>Auto-paused</Trans>
            </Badge>
            <span className="text-muted-foreground text-xs">
              <Trans>{inactiveDuration} idle</Trans>
            </span>
          </div>

          <div className="space-y-2">
            <h3
              id="away-poster-title"
              className="text-foreground text-lg font-semibold"
            >
              <Trans>We paused to protect your session</Trans>
            </h3>
            <p className="text-muted-foreground text-sm">
              <Trans>
                You were inactive for {inactiveDuration}, so we paused the
                document preview to keep session safe.
              </Trans>
            </p>
          </div>

          <div className="pt-2">
            <Button
              onClick={onDismiss}
              className="w-full"
              icon={<Play className="mr-2 h-4 w-4" />}
              text={t`Continue where you left off`}
            />
          </div>

          <p className="text-muted-foreground text-center text-xs">
            <Trans>Or just move your mouse or press any key to continue</Trans>
          </p>
        </div>
      </div>
    </>
  );
}
