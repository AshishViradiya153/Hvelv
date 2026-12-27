import "server-only";

import { dehydrate, type DehydratedState } from "@tanstack/react-query";

import { makeQueryClient } from "@/lib/query/client";

export function dehydrateSeeds(
  seeds?: Record<string, unknown> | null,
): DehydratedState {
  const queryClient = makeQueryClient();

  for (const [key, value] of Object.entries(seeds ?? {})) {
    queryClient.setQueryData([key], value);
  }

  return dehydrate(queryClient);
}
