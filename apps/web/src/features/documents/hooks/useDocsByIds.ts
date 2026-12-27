"use client";

import { useMemo } from "react";
import { useQueries } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import {
  chunkDocumentIds,
  mergeDocumentPages,
  uniqueDocumentIds,
  type DocumentsByIds,
} from "@/features/documents/shared/documentsByIds";
import { planCache } from "@/lib/indexeddb/cache";
import { loadForClientCache } from "@/lib/indexeddb/load";
import { fetchWithClientCache } from "@/lib/indexeddb/revalidate";
import { useHydratedCachePages } from "@/lib/indexeddb/useHydratedCache";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";

type DocumentsByIdsOptions = OrgScope & {
  documentIds: string[];
  enabled?: boolean | undefined;
};

const SCOPE = "hooks/query/content/useDocsByIds:key";

const documentsByIdsSchema = z.object({
  documents: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      contentType: z.string().nullable(),
    }),
  ),
});

const documentsByIdsResponseSchema = z
  .object({ data: documentsByIdsSchema })
  .transform((v) => v.data);

export default function useDocsByIds({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  documentIds,
  enabled = true,
}: DocumentsByIdsOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });

  const ids = useMemo(() => uniqueDocumentIds(documentIds), [documentIds]);
  const chunks = useMemo(() => chunkDocumentIds(ids.toSorted()), [ids]);
  const queryEnabled =
    enabled && Boolean(organizationSlug || organizationId) && ids.length > 0;

  const keys = useMemo(
    () =>
      queryEnabled
        ? chunks
            .map((chunk) =>
              orgDataKey(
                `/api/v1/documents/by-ids?ids=${chunk.join(",")}`,
                organizationSlug,
                organizationId,
              ),
            )
            .filter((key): key is string => key !== null)
        : [],
    [queryEnabled, chunks, organizationSlug, organizationId],
  );

  const scope = useMemo(
    () => ({ organizationId, organizationSlug }),
    [organizationId, organizationSlug],
  );

  const results = useQueries({
    queries: keys.map((key) => ({
      ...apiQueryOptions<DocumentsByIds>(key, SCOPE, (url, init) =>
        fetchWithClientCache<DocumentsByIds>({
          handle: planCache({ url, scope }),
          family: "documents-by-ids",
          signal: init?.signal,
          load: (loadInit) =>
            loadForClientCache<DocumentsByIds>(
              url,
              loadInit,
              documentsByIdsResponseSchema,
            ),
        }),
      ),
    })),
  });

  const hydrated = useHydratedCachePages<DocumentsByIds>({
    urls: keys,
    organizationId,
    requestKey: keys.join("|"),
  });

  const resultData = results.map((result) => result.data);
  const documents = useMemo(
    () =>
      mergeDocumentPages(
        resultData.map((data, index) => data ?? hydrated[index]),
        ids,
      ),
    // resultData elements are RQ-structural-shared; spread keeps the memo
    // honest without depending on the unstable results array identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ids, hydrated, ...resultData],
  );

  return {
    documents,
    isPending:
      queryEnabled &&
      results.some((result, index) => result.isPending && !hydrated[index]),
    isFetching: results.some((result) => result.isFetching),
    error: results.find((result) => result.error)?.error ?? null,
    refetch: async () => {
      await Promise.all(results.map((result) => result.refetch()));
    },
  };
}
