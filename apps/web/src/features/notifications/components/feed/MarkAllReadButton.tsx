"use client";

import { Trans } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";

interface MarkAllReadButtonProps {
  canMark: boolean;
  onMarkAll: () => void;
  disabled?: boolean | undefined;
}

export function MarkAllReadButton({
  canMark,
  onMarkAll,
  disabled = false,
}: MarkAllReadButtonProps) {
  if (!canMark) return null;
  return (
    <Button
      variant="ghost"
      size="sm"
      className="h-7 px-2 text-xs"
      onClick={onMarkAll}
      disabled={disabled}
      text={<Trans>Mark all read</Trans>}
    />
  );
}
