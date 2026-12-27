"use client";

import type { ReactNode } from "react";

interface StepProps {
  title: string;
  children: ReactNode;
}

export function Step({ title, children }: StepProps) {
  return (
    <div className="space-y-2">
      <div className="font-medium">{title}</div>
      {children}
    </div>
  );
}
