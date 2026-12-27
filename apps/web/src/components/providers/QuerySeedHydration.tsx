import type { ReactNode } from "react";
import { HydrationBoundary } from "@tanstack/react-query";

import { dehydrateSeeds } from "@/lib/query/dehydrateSeeds.server";

export function QuerySeedHydration({
  children,
  seeds,
}: {
  children: ReactNode;
  seeds?: Record<string, unknown> | null | undefined;
}) {
  return (
    <HydrationBoundary state={dehydrateSeeds(seeds)}>
      {children}
    </HydrationBoundary>
  );
}
