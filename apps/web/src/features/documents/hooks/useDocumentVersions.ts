"use client";

import { useMemo } from "react";
import {
  useInfiniteQuery,
  useQuery,
  type InfiniteData,
} from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { DocVersion } from "@/features/content/server";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions, disabledQueryKey } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";
import { keepPreviousData } from "@/lib/query/placeholder";

type DocumentVersions = {
  versions: DocVersion[];
  total: number;
  page: number;
  perPage: number;
  pageCount: number;
};

const documentVersionsSchema = z.object({
  versions: z.array(
    z.object({
      id: z.string(),
      versionNumber: z.number(),
      versionName: z.string().nullable(),
      type: z.string().nullable(),
      contentType: z.string().nullable(),
      originalFileName: z.string().nullable(),
      fileSize: z.number().nullable(),
      pageCount: z.number().nullable(),
      length: z.number().nullable(),
      sheetsName: z.array(z.string()),
      isPrimary: z.boolean(),
      processingStatus: z.string(),
      processingError: z.string().nullable(),
      createdAt: z.coerce.date(),
      updatedAt: z.coerce.date(),
      createdBy: z.object({
        id: z.string(),
        name: z.string().nullable(),
        email: z.string(),
        image: z.string().nullable(),
      }),
    }),
  ),
  total: z.number(),
  page: z.number(),
  perPage: z.number(),
  pageCount: z.number(),
});

const documentVersionsResponseSchema = z
  .object({ data: documentVersionsSchema })
  .transform((v) => v.data);

const EMPTY_VERSIONS: DocumentVersions["versions"] = [];

export const DEFAULT_VERSIONS_PER_PAGE = 25;

export const VERSIONS_PAGE_KEY = "versionsPage";
export const VERSIONS_PER_PAGE_KEY = "versionsPerPage";

function documentVersionsPath(
  documentId: string,
  page: number,
  perPage: number,
  sort?: string | undefined,
): string {
  const params = new URLSearchParams({
    page: String(page),
    perPage: String(perPage),
  });
  if (sort) params.set("sort", sort);
  return `/api/v1/documents/${encodeURIComponent(documentId)}/versions?${params.toString()}`;
}

type DocumentVersionsOptions = OrgScope & {
  documentId: string;
  page?: number | undefined;
  perPage?: number | undefined;
  sort?: string | undefined;
  enabled?: boolean | undefined;
};

export default function useDocumentVersions({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  documentId,
  page = 1,
  perPage = DEFAULT_VERSIONS_PER_PAGE,
  sort,
  enabled = true,
}: DocumentVersionsOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled =
    enabled && Boolean(organizationSlug || organizationId) && documentId;

  const key = orgDataKey(
    queryEnabled ? documentVersionsPath(documentId, page, perPage, sort) : null,
    organizationSlug,
    organizationId,
  );

  const { data, isFetching, error, refetch } = useQuery({
    ...apiQueryOptions<DocumentVersions>(
      key,
      "hooks/query/content/useDocumentVersions:key",
      (url, init) => fetcherSchema(url, documentVersionsResponseSchema, init),
    ),
    placeholderData: keepPreviousData<DocumentVersions>(key),
  });

  return {
    versions: data?.versions ?? EMPTY_VERSIONS,
    total: data?.total ?? 0,
    page: data?.page ?? 1,
    perPage: data?.perPage ?? perPage,
    pageCount: data?.pageCount ?? 1,
    isPending: key && !data && !error,
    isFetching,
    error,
    refetch,
  };
}

/** Every version (all pages) for consumers that need the complete list —
 * the paginated hook above would silently truncate past its first page. */
export function useAllDocumentVersions({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  documentId,
  enabled = true,
}: OrgScope & { documentId: string; enabled?: boolean | undefined }) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled =
    enabled && Boolean(organizationSlug || organizationId) && documentId;
  const key = queryEnabled
    ? orgDataKey(
        documentVersionsPath(documentId, 1, DEFAULT_VERSIONS_PER_PAGE),
        organizationSlug,
        organizationId,
      )
    : null;

  /* eslint-disable @tanstack/query/exhaustive-deps -- documentId is encoded in the org-scoped key URL */
  const query = useInfiniteQuery<
    DocumentVersions,
    Error,
    InfiniteData<DocumentVersions, number>,
    readonly unknown[],
    number
  >({
    queryKey: key
      ? ([key, "all-versions"] as const)
      : disabledQueryKey("hooks/query/content/useAllDocumentVersions:key"),
    queryFn: ({ pageParam, signal }) => {
      const url = orgDataKey(
        documentVersionsPath(documentId, pageParam, DEFAULT_VERSIONS_PER_PAGE),
        organizationSlug,
        organizationId,
      );
      if (!url) throw new Error("Missing org scope for document versions");
      return fetcherSchema(url, documentVersionsResponseSchema, { signal });
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.page < lastPage.pageCount ? lastPage.page + 1 : undefined,
    enabled: Boolean(queryEnabled && key !== null),
  });
  /* eslint-enable @tanstack/query/exhaustive-deps */

  const versions = useMemo(
    () => query.data?.pages.flatMap((page) => page.versions) ?? EMPTY_VERSIONS,
    [query.data],
  );

  return {
    versions,
    isPending: Boolean(key) && query.isPending,
    isFetching: query.isFetching,
    error: query.error,
  };
}
