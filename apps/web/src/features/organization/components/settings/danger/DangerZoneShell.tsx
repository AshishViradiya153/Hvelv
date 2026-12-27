"use client";

import type { ReactNode } from "react";

import { Button } from "@hvelv/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";

interface ZoneShellProps {
  title: string;
  actionLabel: string;
  description: ReactNode;
  onOpen: () => void;
  openLabel?: string | undefined;
  blocked?: ReactNode | undefined;
  disabled?: boolean | undefined;
  "aria-busy"?: boolean | undefined;
}

export function DangerZoneShell({
  title,
  actionLabel,
  description,
  onOpen,
  openLabel,
  blocked,
  disabled = false,
  "aria-busy": ariaBusy,
}: ZoneShellProps) {
  const buttonLabel = openLabel ?? actionLabel;

  return (
    <Card className="border-destructive/30 gap-0 overflow-hidden p-0! shadow-none">
      <CardHeader className="flex flex-col gap-0 border-b py-2!">
        <CardTitle className="text-destructive text-base font-medium">
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent
        aria-busy={ariaBusy}
        className="flex flex-col gap-4 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm font-medium">{actionLabel}</p>
          <div className="text-muted-foreground text-xs leading-relaxed [&_p]:leading-relaxed">
            {description}
          </div>
          {blocked ? (
            <p className="text-destructive mt-2 text-xs leading-relaxed">
              {blocked}
            </p>
          ) : null}
        </div>
        <Button
          type="button"
          variant={blocked ? "outline" : "destructive"}
          className="w-full shrink-0 sm:w-auto"
          onClick={onOpen}
          disabled={disabled}
          text={buttonLabel}
        />
      </CardContent>
    </Card>
  );
}
