import {
  MutationCache,
  QueryCache,
  QueryClient,
  type QueryKey,
} from "@tanstack/react-query";

import { isAbortError, readErrorStatus } from "@/lib/api/clientErrors";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import { shouldRetry } from "@/lib/query/retry";

const MINUTE = 60_000;

/** URL-state table params (and per-link variants) from the shared key map. */
const TABLE_PARAM_NAMES = new Set<string>([
  ...Object.values(QUERY_KEYS).flatMap((group) => Object.values(group)),
  // Table params that live outside QUERY_KEYS, plus per-link variants whose
  // names carry a link id suffix (e.g. `rvPage_<id>`).
  "name",
  "tagId",
  "isArchived",
  "linksSort",
  "activeFilter",
  "include",
  "parentId",
  "folderId",
  "linkVisitsPage",
  "linkVisitsPerPage",
  "linkVisitsSort",
  "lvVw",
  "lvVo",
  "rvPage",
  "rvPerPage",
  "rvSort",
  "rvVw",
  "rvVo",
  "rvVc",
  "cvPage",
  "cvPerPage",
  "cvSort",
  "cvVw",
  "cvVo",
  "drvdVc",
  "davVo",
  "dalVo",
  "davlVo",
  "alVc",
  "gvVc",
]);

function isTableQueryKey(queryKey: QueryKey): boolean {
  const key = queryKey[0];
  if (typeof key !== "string" || !key.startsWith("/api/")) return false;

  const query = key.includes("?") ? (key.split("?")[1] ?? "") : "";
  for (const name of new URLSearchParams(query).keys()) {
    const base = name.replace(/_[^_]+$/, "");
    if (TABLE_PARAM_NAMES.has(name) || TABLE_PARAM_NAMES.has(base)) {
      return true;
    }
  }
  return false;
}

/** Focus refetch only for stale, non-table queries; polling stays per-query. */
function shouldRefetchOnFocus(query: {
  isStale: () => boolean;
  queryKey: QueryKey;
}): boolean {
  return !isTableQueryKey(query.queryKey) && query.isStale();
}

/** Unexpected = worth a log line: aborts and expected 4xx stay silent. */
function isUnexpectedError(error: unknown): boolean {
  if (isAbortError(error)) return false;
  const status = readErrorStatus(error);
  return status === undefined || status >= 500;
}

export function makeQueryClient() {
  // Central error classifier: log unexpected query/mutation failures once
  // per fingerprint per window. No toasts here — hooks own UX — never aborts/4xx.
  const recent = new Map<string, number>();
  const report = (kind: "query" | "mutation", key: unknown, error: unknown) => {
    if (!isUnexpectedError(error)) return;
    const fingerprint = `${kind}:${JSON.stringify(key ?? "")}:${error instanceof Error ? error.message : String(error)}`;
    const now = Date.now();
    const last = recent.get(fingerprint);
    if (last !== undefined && now - last < 10_000) return;
    if (recent.size > 200) {
      const oldest = recent.keys().next().value;
      if (oldest !== undefined) recent.delete(oldest);
    }
    recent.set(fingerprint, now);
    console.error(`[${kind}-error]`, fingerprint, error);
  };

  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => report("query", query.queryKey, error),
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _onMutateResult, mutation) =>
        report("mutation", mutation.options.mutationKey, error),
    }),
    defaultOptions: {
      queries: {
        staleTime: MINUTE,
        gcTime: 30 * MINUTE,
        retry: shouldRetry,
        refetchOnWindowFocus: shouldRefetchOnFocus,
        refetchOnReconnect: (query) => query.isStale(),
        // No global refetchInterval: polling is opt-in for active jobs only.
        networkMode: "online",
      },
      mutations: {
        retry: false,
        networkMode: "online",
      },
    },
  });
}

let browserQueryClient: QueryClient | undefined;

/** Browser singleton; fresh client per server request. */
export function getQueryClient(): QueryClient {
  if (typeof window === "undefined") {
    return makeQueryClient();
  }
  return (browserQueryClient ??= makeQueryClient());
}

async function clearQueryCache(): Promise<void> {
  if (typeof window === "undefined") return;
  const client = browserQueryClient;
  if (!client) return;
  await client.cancelQueries();
  client.clear();
}

/** Drop query + web storage caches on identity reset. */
export async function clearClientCaches(): Promise<void> {
  await clearQueryCache();
  // Both imports pull in the Dexie-backed cache; they must stay off the root
  // provider's first-load import chain and only run on an identity reset.
  const [{ evictAllCatalogs }, { clearAppClientStorage }] = await Promise.all([
    import("@/lib/local-first/catalogRegistry"),
    import("@/lib/utils/clearAppClientStorage"),
  ]);
  evictAllCatalogs();
  await clearAppClientStorage();
}
