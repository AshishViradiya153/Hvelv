"use client";

import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@hvelv/ui/components/empty";

interface TableEmptyStateProps {
  icon: React.ComponentType<{
    className?: string | undefined;
    size?: number | undefined;
  }>;
  title: React.ReactNode;
  description: React.ReactNode;
  actions?: React.ReactNode | undefined;
}

export function TableEmptyState({
  icon: Icon,
  title,
  description,
  actions,
}: TableEmptyStateProps) {
  return (
    <Empty className="border-0 p-6 md:p-10">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon className="text-muted-foreground h-6 w-6" />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {actions ? (
        <EmptyContent>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {actions}
          </div>
        </EmptyContent>
      ) : null}
    </Empty>
  );
}
