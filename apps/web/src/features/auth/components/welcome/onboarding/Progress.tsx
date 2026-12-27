"use client";

import { cn } from "@hvelv/ui/lib/utils";

import { useMessages } from "./hooks/useMessages";

interface ProgressProps {
  currentStep: number;
  totalSteps: number;
  completedStep?: number | undefined;
}

export function Progress({
  currentStep,
  totalSteps,
  completedStep = 0,
}: ProgressProps) {
  const messages = useMessages();

  return (
    <div
      className="fixed bottom-[max(1.5rem,env(safe-area-inset-bottom))] left-1/2 z-10 -translate-x-1/2"
      role="progressbar"
      aria-valuenow={currentStep}
      aria-valuemin={1}
      aria-valuemax={totalSteps}
      aria-label={messages.progressStepLabel(currentStep, totalSteps)}
    >
      <div className="mx-auto flex items-center gap-1.5">
        {Array.from({ length: totalSteps }).map((_, index) => {
          const stepNumber = index + 1;
          const isCompleted =
            completedStep >= stepNumber || currentStep > stepNumber;
          const isActive = currentStep === stepNumber && !isCompleted;
          const filled = isCompleted || isActive;

          return (
            <div
              key={stepNumber}
              className={cn(
                "bg-border/50 relative h-1 w-10 flex-1 overflow-hidden rounded-full",
                isActive && "bg-border/70",
              )}
            >
              <div
                className={cn(
                  "bg-primary absolute inset-y-0 left-0 w-full origin-left rounded-full transition-transform duration-500",
                  filled ? "scale-x-100" : "scale-x-0",
                  isActive && "animate-pulse",
                )}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
