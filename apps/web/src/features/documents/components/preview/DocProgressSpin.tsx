"use client";

import { useCallback, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { CircularProgressCombined } from "@hvelv/ui/components/circularLoading";
import { RefreshCw } from "@hvelv/ui/components/icons";
import { Spinner } from "@hvelv/ui/components/spinner";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import { cn } from "@hvelv/ui/lib/utils";

import { useDocProgress } from "@/features/content";
import { rerunDocumentProcessing } from "@/lib/actions/doc";

type Props = {
  versionId: string | null | undefined;
  organizationId: string;
  size?: "sm" | "md" | undefined;
  onDone?: (() => void) | undefined;
  failed?: boolean | undefined;
  /** Terminal failure (attempts exhausted): retry would fail identically. */
  failedTerminal?: boolean | undefined;
};

const RING_SIZE: Record<NonNullable<Props["size"]>, number> = {
  sm: 24,
  md: 36,
};

const RING_THICKNESS: Record<NonNullable<Props["size"]>, number> = {
  sm: 3,
  md: 3.5,
};

const BUTTON_SIZE: Record<NonNullable<Props["size"]>, string> = {
  sm: "size-6",
  md: "size-9",
};

export function DocProgressSpin({
  versionId,
  organizationId,
  size = "sm",
  onDone,
  failed: versionFailed = false,
  failedTerminal = false,
}: Props) {
  const { t } = useLingui();
  const {
    status,
    failed: runFailed,
    show,
  } = useDocProgress(versionId, {
    onDone,
  });
  const [retrying, setRetrying] = useState(false);

  const isFailed = versionFailed || runFailed;

  const progress = status.progress;
  const hasProgress = progress > 0;
  const displayProgress = Math.round(progress);

  const handleRetry = useCallback(async () => {
    if (!versionId) return;
    setRetrying(true);
    try {
      const result = await rerunDocumentProcessing({
        versionId,
        organizationId,
      });
      if (!result.success) {
        toast.error(result.error || t`Failed to restart processing`);
        return;
      }
      toast.success(t`Processing restarted`);
      onDone?.();
    } catch {
      toast.error(t`Failed to restart processing`);
    } finally {
      setRetrying(false);
    }
  }, [versionId, organizationId, onDone, t]);

  if (!isFailed && !show) return null;

  if (isFailed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={() => void handleRetry()}
            disabled={retrying || failedTerminal}
            aria-label={t`Retry processing`}
            className={cn(
              "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:ring-ring flex cursor-pointer items-center justify-center rounded-full transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-70",
              BUTTON_SIZE[size],
            )}
          >
            {retrying ? (
              <Spinner className={size === "md" ? "size-4" : "size-3"} />
            ) : (
              <RefreshCw className={size === "md" ? "size-4" : "size-3"} />
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent>
          <p className="text-destructive text-xs">
            {retrying
              ? t`Retrying processing...`
              : failedTerminal
                ? t`Processing failed permanently`
                : t`Processing failed - click to retry`}
          </p>
        </TooltipContent>
      </Tooltip>
    );
  }

  if (!hasProgress) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <div className="flex items-center justify-center">
            <Spinner className={size === "md" ? "size-4" : "size-3"} />
          </div>
        </TooltipTrigger>
        <TooltipContent>
          <p className="text-xs">{t`Processing…`}</p>
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="flex items-center justify-center">
          <CircularProgressCombined
            value={progress}
            size={RING_SIZE[size]}
            thickness={RING_THICKNESS[size]}
          />
        </div>
      </TooltipTrigger>
      <TooltipContent>
        <p className="text-muted-foreground text-xs">
          {t`${displayProgress}% finished`}
        </p>
      </TooltipContent>
    </Tooltip>
  );
}
