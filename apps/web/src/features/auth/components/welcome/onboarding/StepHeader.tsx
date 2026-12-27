"use client";

import type { ReactNode } from "react";

interface StepHeaderProps {
  icon: ReactNode;
  title: string;
  description: ReactNode;
  tone?: "default" | "success" | undefined;
  bare?: boolean | undefined;
}

export function StepHeader({
  icon,
  title,
  description,
  tone = "default",
  bare = false,
}: StepHeaderProps) {
  return (
    <div className="space-y-3 text-center">
      {bare ? (
        <div className="flex justify-center">{icon}</div>
      ) : (
        <div
          className={
            tone === "success"
              ? "bg-primary/10 text-primary mx-auto flex h-16 w-16 items-center justify-center rounded-full"
              : "bg-muted text-muted-foreground mx-auto flex h-16 w-16 items-center justify-center rounded-full"
          }
        >
          {icon}
        </div>
      )}
      <div className="space-y-2">
        <h1 className="text-foreground text-3xl font-semibold">{title}</h1>
        <p className="text-muted-foreground mx-auto max-w-md text-sm text-balance">
          {description}
        </p>
      </div>
    </div>
  );
}
