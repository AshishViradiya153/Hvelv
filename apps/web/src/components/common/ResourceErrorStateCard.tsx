"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { AlertTriangle } from "@hvelv/ui/components/icons";

import { EmptyStateCard } from "@/components/common/EmptyStateCard";

interface ResourceErrorStateCardProps {
  title?: React.ReactNode | undefined;
  description?: React.ReactNode | undefined;
  onRetry?: (() => void) | undefined;
  retryLabel?: string | undefined;
}

/** Failed-read state; an empty list must never stand in for a failed read. */
export function ResourceErrorStateCard({
  title = <Trans>Could not load this data</Trans>,
  description = (
    <Trans>The last request failed. Retry before you change anything.</Trans>
  ),
  onRetry,
  retryLabel,
}: ResourceErrorStateCardProps) {
  const { t } = useLingui();

  return (
    <EmptyStateCard
      icon={AlertTriangle}
      title={title}
      description={description}
    >
      {onRetry ? (
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
          text={retryLabel ?? t`Retry`}
        />
      ) : null}
    </EmptyStateCard>
  );
}
