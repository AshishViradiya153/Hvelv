import type { ReactNode } from "react";

import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@hvelv/ui/components/empty";

interface DropOverlayProps {
  title: string;
  description?: ReactNode | undefined;
}

export function DropOverlay({ title, description }: DropOverlayProps) {
  return (
    <div className="pointer-events-none absolute inset-0 z-50">
      <div className="bg-sidebar absolute inset-0 rounded-md border" />
      <div className="border-sidebar-primary-foreground! absolute inset-0 m-2 rounded-lg border border-dashed" />
      <div className="absolute top-1/2 left-1/2 z-10 -translate-x-1/2 -translate-y-1/2 px-2">
        <Empty>
          <EmptyHeader>
            <EmptyTitle>{title}</EmptyTitle>
            {description ? (
              <EmptyDescription>{description}</EmptyDescription>
            ) : null}
          </EmptyHeader>
        </Empty>
      </div>
    </div>
  );
}
