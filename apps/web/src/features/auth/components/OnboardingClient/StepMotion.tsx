"use client";

import type { ReactNode } from "react";

export function StepMotion({
  stepKey,
  children,
}: {
  stepKey: string;
  children: ReactNode;
}) {
  return <div key={stepKey}>{children}</div>;
}
