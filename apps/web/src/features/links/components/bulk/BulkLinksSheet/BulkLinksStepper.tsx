"use client";

import { useLingui } from "@lingui/react/macro";

import { Check } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import type { BulkStep } from "@/features/links/shared/bulk/bulkCreateLinkMapper.ts";

const BULK_STEPS: BulkStep[] = ["defaults", "upload", "review", "results"];

export function BulkLinksStepper({
  current,
  onStepClick,
}: {
  current: BulkStep;
  onStepClick?: ((step: BulkStep) => void) | undefined;
}) {
  const { t } = useLingui();
  const labels: Record<BulkStep, string> = {
    defaults: t`Defaults`,
    upload: t`Upload`,
    review: t`Review`,
    results: t`Done`,
  };
  const currentIndex = BULK_STEPS.indexOf(current);

  return (
    <nav
      className="flex flex-wrap items-center gap-1 text-xs"
      aria-label={t`Bulk link creation steps`}
    >
      {BULK_STEPS.map((step, index) => {
        const isComplete = index < currentIndex;
        const isCurrent = step === current;
        const isFuture = index > currentIndex;
        const clickable = isComplete && onStepClick;

        return (
          <div key={step} className="flex items-center gap-1">
            {index > 0 && (
              <span className="text-muted-foreground px-0.5">→</span>
            )}
            <button
              type="button"
              disabled={!clickable}
              onClick={() => clickable && onStepClick(step)}
              className={cn(
                "inline-flex items-center gap-1 rounded-md px-2 py-1 transition-colors",
                isCurrent && "bg-accent text-accent-foreground font-medium",
                isComplete && "text-foreground hover:bg-muted cursor-pointer",
                isFuture && "text-muted-foreground cursor-default",
                !clickable && !isCurrent && "pointer-events-none",
              )}
            >
              {isComplete ? (
                <Check className="h-3 w-3 shrink-0" aria-hidden />
              ) : (
                <span className="w-3 text-center">{index + 1}</span>
              )}
              {labels[step]}
            </button>
          </div>
        );
      })}
    </nav>
  );
}
