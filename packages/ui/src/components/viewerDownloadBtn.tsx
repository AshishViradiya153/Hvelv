"use client";

import { Download } from "@hvelv/ui/components/icons";

import { cn } from "../lib/utils";
import { Button } from "./button";

export function ViewerDownloadBtn({
  onClick,
  loading = false,
  label = "Download",
  className,
}: {
  onClick: () => void;
  loading?: boolean | undefined;
  label?: string | undefined;
  className?: string | undefined;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className={cn(className)}
      aria-label={label}
      tooltip={label}
      icon={<Download className="size-4" />}
      disabled={loading}
      onClick={onClick}
    />
  );
}
