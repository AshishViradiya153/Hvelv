"use client";

import { Trans } from "@lingui/react/macro";

import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@hvelv/ui/components/empty";
import { Download } from "@hvelv/ui/components/icons";

import { EmptyStateCard } from "@/components/common/EmptyStateCard";

export function DownloadEmptyContent() {
  return (
    <Empty className="flex flex-1 flex-col justify-center border-0 p-0">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Download className="text-muted-foreground h-6 w-6" />
        </EmptyMedia>
        <EmptyTitle>
          <Trans>No exports yet</Trans>
        </EmptyTitle>
        <EmptyDescription>
          <Trans>
            Use Download on a folder or dataroom to create your first export. It
            will appear here when ready.
          </Trans>
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

export function DownloadEmptyState() {
  return (
    <EmptyStateCard
      icon={Download}
      title={<Trans>No exports yet</Trans>}
      description={
        <Trans>
          Use Download on a folder or dataroom to create your first export. It
          will appear here when ready.
        </Trans>
      }
    />
  );
}
