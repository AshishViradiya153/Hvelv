"use client";

import { ChevronRight } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

export type ImportWizardStep = "browse" | "place" | "review";
export type ImportWizardStepOrProgress = ImportWizardStep | "progress";

export function ImportWizardSteps({
  steps,
  step,
  browseLabel,
  placeLabel,
  reviewLabel,
}: {
  steps: readonly ImportWizardStep[];
  step: ImportWizardStepOrProgress;
  browseLabel: string;
  placeLabel: string;
  reviewLabel: string;
}) {
  return (
    <div className="flex gap-2 border-b px-4 pb-3 text-xs">
      {steps.map((item, index) => {
        const active =
          step === item || (step === "progress" && item === "review");
        const reached =
          item === "browse" ||
          (item === "place" && step !== "browse") ||
          (item === "review" && (step === "review" || step === "progress"));
        const label =
          item === "browse"
            ? browseLabel
            : item === "place"
              ? placeLabel
              : reviewLabel;
        return (
          <div
            key={item}
            className={cn(
              "flex items-center gap-1.5",
              active ? "text-foreground font-medium" : "text-muted-foreground",
            )}
          >
            <span
              className={cn(
                "flex size-5 items-center justify-center rounded-full border text-xs",
                reached && "border-foreground",
              )}
            >
              {index + 1}
            </span>
            {label}
            {index < steps.length - 1 ? (
              <ChevronRight className="text-muted-foreground h-3 w-3" />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
