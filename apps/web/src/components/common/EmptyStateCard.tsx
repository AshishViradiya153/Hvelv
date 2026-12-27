"use client";

import { Card, CardContent } from "@hvelv/ui/components/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@hvelv/ui/components/empty";
import { cn } from "@hvelv/ui/lib/utils";

interface EmptyStateCardProps {
  icon: React.ComponentType<{
    className?: string | undefined;
    size?: number | undefined;
  }>;
  title: React.ReactNode;
  description?: React.ReactNode | undefined;
  children?: React.ReactNode | undefined;
  /** Set to false to render the card at its natural height instead of filling the available space. */
  fullHeight?: boolean | undefined;
}

export function EmptyStateCard({
  icon: Icon,
  title,
  description,
  children,
  fullHeight = true,
}: EmptyStateCardProps) {
  return (
    <Card
      className={cn(
        "bg-card flex h-full w-full flex-1 flex-col gap-0 rounded-md border py-0 shadow-sm",
        fullHeight && "min-h-[max(100%,min(60svh,32rem))]",
      )}
    >
      <CardContent className="flex min-h-0 flex-1 items-center justify-center p-6 md:p-10">
        <Empty className="border-0 p-0">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Icon className="text-muted-foreground h-6 w-6" />
            </EmptyMedia>
            <EmptyTitle>{title}</EmptyTitle>
            {description ? (
              <EmptyDescription>{description}</EmptyDescription>
            ) : null}
          </EmptyHeader>
          {children ? (
            <EmptyContent>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {children}
              </div>
            </EmptyContent>
          ) : null}
        </Empty>
      </CardContent>
    </Card>
  );
}
