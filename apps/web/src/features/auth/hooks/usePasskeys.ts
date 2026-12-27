"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";
import { skipToken, useQuery } from "@tanstack/react-query";

import {
  fetchPasskeys,
  type PasskeyRecord,
} from "@/features/auth/shared/passkeys/passkeyClient.ts";
import { PASSKEYS } from "@/lib/i18n/globalTerms";
import { disabledQueryKey } from "@/lib/query/options";

export function usePasskeys(userId: string | null | undefined) {
  const { t } = useLingui();

  const { data, error, isLoading, refetch } = useQuery<PasskeyRecord[]>({
    queryKey: userId
      ? ["passkeys", userId, t]
      : disabledQueryKey("hooks/auth/usePasskeys:userId"),
    queryFn: userId
      ? () => fetchPasskeys(t`Could not load ${PASSKEYS}.`)
      : skipToken,
  });

  const hasPasskey = useMemo(() => (data?.length ?? 0) > 0, [data]);

  return { passkeys: data, hasPasskey, error, isLoading, refetch };
}
