"use client";

import { skipToken, useQuery } from "@tanstack/react-query";

import { loadDeleteCheck } from "@/lib/actions/deletion";
import type { DeleteCheck, DeleteCheckInput } from "@/lib/deletion/types";
import { disabledQueryKey } from "@/lib/query/options";

export function useDeleteCheck(input: DeleteCheckInput | null) {
  const key = input
    ? input.target === "account"
      ? (["delete-check", "account"] as const)
      : (["delete-check", "organization", input.organizationId] as const)
    : null;

  // eslint-disable-next-line @tanstack/query/exhaustive-deps -- key encodes target+orgId
  const { data, error, isLoading, refetch } = useQuery<DeleteCheck | null>({
    queryKey: key ?? disabledQueryKey("hooks/deletion/useDeleteCheck:key"),
    queryFn: key
      ? async () => {
          if (!input) return null;
          const result = await loadDeleteCheck(input);
          if (!result.success) {
            throw new Error(result.error || "Failed to load deletion check");
          }
          return result.data;
        }
      : skipToken,
  });

  return { data, error, isLoading, refetch };
}
