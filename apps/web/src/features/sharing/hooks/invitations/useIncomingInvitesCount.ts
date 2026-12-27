import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";

const INCOMING_INVITES_COUNT_KEY = "/api/invitations/incoming?count=true";

const countSchema = z.object({ count: z.number() });

// A failed count is not "no invitations": schema/fetch failures propagate so
// the badge shows the failure rather than a confident zero.
async function fetchCount(url: string, init?: RequestInit): Promise<number> {
  const data = await fetcherSchema(url, countSchema, {
    method: "GET",
    credentials: "include",
    ...init,
  });
  return data.count;
}

export default function useIncomingInvitesCount({
  enabled = true,
}: {
  enabled?: boolean | undefined;
} = {}) {
  const key = enabled ? INCOMING_INVITES_COUNT_KEY : null;

  const {
    data: count,
    isFetching,
    isPending,
    error,
    refetch,
  } = useQuery({
    ...apiQueryOptions<number>(key, "incoming-invites:count", fetchCount),
  });

  return {
    // Undefined, not 0: a failed count must not look like "no invitations".
    count,
    isPending: Boolean(key) && isPending,
    isFetching,
    isError: Boolean(error),
    error,
    refetch,
  };
}
