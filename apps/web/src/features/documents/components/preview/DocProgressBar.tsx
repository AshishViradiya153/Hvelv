"use client";

import { useLingui } from "@lingui/react/macro";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";

import { useDocProgress } from "@/features/content";

type Props = {
  versionId: string | null | undefined;
  onDone?: (() => void) | undefined;
};

export function DocProgressBar({ versionId, onDone }: Props) {
  const { t } = useLingui();
  const { status, loading, show } = useDocProgress(versionId, { onDone });

  if (!show) return null;

  const total = 20;
  const filled = Math.round((status.progress / 100) * total);

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="flex w-full items-center gap-2">
          <div className="flex flex-1 items-center gap-0.5">
            {Array.from({ length: total }).map((_, i) => (
              <div
                key={`seg-${i}`}
                className={
                  i < filled
                    ? "bg-foreground-lighter h-2 flex-1 rounded-sm transition-colors"
                    : "bg-muted h-2 flex-1 rounded-sm transition-colors"
                }
              />
            ))}
          </div>
        </div>
      </TooltipTrigger>
      <TooltipContent>
        <p className="text-muted-foreground text-xs">
          {status.text || (loading ? t`Queued...` : t`Processing...`)}
        </p>
      </TooltipContent>
    </Tooltip>
  );
}
