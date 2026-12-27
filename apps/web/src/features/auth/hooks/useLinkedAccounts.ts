"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";
import { skipToken, useQuery } from "@tanstack/react-query";

import { listAccounts } from "@/features/auth/shared/core/authClient.ts";
import { disabledQueryKey } from "@/lib/query/options";

export type LinkedAccount = {
  providerId: string;
};

async function fetchLinkedAccounts(
  loadErrorMessage: string,
): Promise<LinkedAccount[]> {
  const { data, error } = await listAccounts();
  if (error) {
    throw new Error(error.message ?? loadErrorMessage);
  }
  return data;
}

export function useLinkedAccounts(userId: string | undefined) {
  const { t } = useLingui();

  const {
    data: accounts,
    error,
    isLoading,
  } = useQuery({
    queryKey: userId
      ? ["linked-accounts", userId, t]
      : disabledQueryKey("hooks/auth/useLinkedAccounts:userId"),
    queryFn: userId
      ? () => fetchLinkedAccounts(t`Could not load account settings.`)
      : skipToken,
  });

  const hasCredential = useMemo(
    () => accounts?.some((a) => a.providerId === "credential") ?? false,
    [accounts],
  );

  return {
    accounts,
    hasCredential,
    error,
    isLoading,
  };
}
