"use client";

import type { ReactNode } from "react";

import { CheckCircle2 } from "@hvelv/ui/components/icons";

import { StepHeader } from "./StepHeader";

interface SuccessCardProps {
  title: string;
  description: ReactNode;
  action?: ReactNode | undefined;
}

export function SuccessCard({ title, description, action }: SuccessCardProps) {
  return (
    <div className="space-y-6">
      <StepHeader
        tone="success"
        icon={<CheckCircle2 className="h-8 w-8" aria-hidden />}
        title={title}
        description={description}
      />
      {action ? <div className="flex justify-center">{action}</div> : null}
    </div>
  );
}
