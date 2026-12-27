import {
  mutationOptions,
  type QueryClient,
  type QueryFilters,
} from "@tanstack/react-query";

import { matchesResource } from "./invalidation";

export const mutationKeys = {
  links: (organizationSlug: string, action: string) =>
    ["mutation", "links", organizationSlug, action] as const,
  rooms: (organizationSlug: string, action: string) =>
    ["mutation", "rooms", organizationSlug, action] as const,
  documents: (organizationSlug: string, action: string) =>
    ["mutation", "documents", organizationSlug, action] as const,
  tasks: (organizationSlug: string, roomId: string, action: string) =>
    ["mutation", "tasks", organizationSlug, roomId, action] as const,
  qa: (organizationSlug: string, roomId: string, action: string) =>
    ["mutation", "qa", organizationSlug, roomId, action] as const,
  members: (organizationSlug: string, action: string) =>
    ["mutation", "members", organizationSlug, action] as const,
  // `scope` is the organization slug or id, whichever the caller has; it only
  // namespaces mutation state (devtools / useIsMutating), never cache reads.
  notifications: (scope: string, action: string) =>
    ["mutation", "notifications", scope, action] as const,
};

type MutationKey = readonly unknown[];

/** One key per user intent, so a double click or a retry is one write. */
export function createActionKey(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

/** The cache entries one resource is read under. */
export function orgUrlFilters(
  prefix: string,
  organizationSlug: string,
): QueryFilters {
  return {
    predicate: ({ queryKey }) => {
      const url: unknown = Array.isArray(queryKey) ? queryKey[0] : queryKey;
      return (
        typeof url === "string" &&
        matchesResource(url, prefix, organizationSlug)
      );
    },
  };
}

type CrudMutationOptions<TData, TVariables> = {
  mutationKey: MutationKey;
  mutationFn: (variables: TVariables) => Promise<TData>;
  invalidate: () => Promise<unknown>;
  invalidateOn?: "success" | "settled" | undefined;
};

/** Returning the invalidation promise keeps the mutation pending until fresh scoped data lands. */
export function crudMutationOptions<TData, TVariables>({
  mutationKey,
  mutationFn,
  invalidate,
  invalidateOn = "success",
}: CrudMutationOptions<TData, TVariables>) {
  return mutationOptions({
    mutationKey,
    mutationFn,
    ...(invalidateOn === "success"
      ? { onSuccess: () => invalidate() }
      : { onSettled: () => invalidate() }),
  });
}

type OptimisticMutationOptions<TData, TVariables> = {
  mutationKey: MutationKey;
  mutationFn: (variables: TVariables) => Promise<TData>;
  queryClient: QueryClient;
  queryFilters: QueryFilters;
  update: (current: unknown, variables: TVariables) => unknown;
  invalidate: () => Promise<unknown>;
};

/** Reversible cache change: cancel, snapshot, optimistic write, rollback, then always revalidate. */
export function optimisticMutationOptions<TData, TVariables>({
  mutationKey,
  mutationFn,
  queryClient,
  queryFilters,
  update,
  invalidate,
}: OptimisticMutationOptions<TData, TVariables>) {
  return mutationOptions({
    mutationKey,
    mutationFn,
    onMutate: async (variables) => {
      await queryClient.cancelQueries(queryFilters);
      const snapshot = queryClient.getQueriesData(queryFilters);
      queryClient.setQueriesData(queryFilters, (current) =>
        update(current, variables),
      );
      return snapshot;
    },
    onError: (_error, _variables, snapshot) => {
      for (const [queryKey, data] of snapshot ?? []) {
        queryClient.setQueryData(queryKey, data);
      }
    },
    onSettled: () => invalidate(),
  });
}
