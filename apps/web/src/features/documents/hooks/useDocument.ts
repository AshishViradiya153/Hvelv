"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";
import type { DocumentDetail } from "@/lib/types/content";

export type { DocumentDetail } from "@/lib/types/content";

type WireDocumentDetail = Omit<DocumentDetail, "createdAt"> & {
  createdAt: string;
};

const wireDocumentDetailSchema = z.object({
  id: z.string(),
  nodeId: z.string().nullable().optional(),
  name: z.string(),
  description: z.string().nullable(),
  type: z.string().nullable(),
  contentType: z.string().nullable(),
  createdAt: z.string(),
  pageCount: z.number().nullable(),
  fileSize: z.number().nullable(),
  downloadOnly: z.boolean(),
  viewOrientation: z.enum(["HORIZONTAL", "VERTICAL"]),
  metadata: z.unknown().nullable(),
  isAgreement: z.boolean(),
  isArchived: z.boolean(),
  rowVersion: z.number(),
  agreementLinksCount: z.number(),
  libraryVisible: z.boolean(),
  parentId: z.string().nullable(),
  tagIds: z.array(z.string()),
  datarooms: z.array(z.object({ id: z.string(), name: z.string() })),
  versions: z
    .array(z.object({ id: z.string(), versionNumber: z.number() }))
    .optional(),
  processing: z
    .object({
      versionId: z.string().nullable(),
      shouldShow: z.boolean(),
      failed: z.boolean(),
      failedTerminal: z.boolean(),
    })
    .optional(),
});

const wireDocumentDetailResponseSchema = z
  .object({ data: wireDocumentDetailSchema })
  .transform((v) => v.data);

type DocumentOptions = OrgScope & {
  documentId: string;
  enabled?: boolean | undefined;
};

export default function useDocument({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  documentId,
  enabled = true,
}: DocumentOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled =
    enabled && Boolean(organizationSlug || organizationId) && documentId;

  const key = orgDataKey(
    queryEnabled ? `/api/v1/documents/${documentId}/detail` : null,
    organizationSlug,
    organizationId,
  );

  const {
    data: document,
    isFetching,
    isPending,
    error,
    refetch,
  } = useQuery({
    ...apiQueryOptions<WireDocumentDetail>(
      key,
      "hooks/query/content/useDocument:key",
      (url, init) => fetcherSchema(url, wireDocumentDetailResponseSchema, init),
    ),
    // Wire createdAt is an ISO string; revive for Date consumers.
    select: (wire): DocumentDetail => ({
      ...wire,
      createdAt: new Date(wire.createdAt),
    }),
  });

  return {
    document,
    isPending: Boolean(key) && isPending,
    isFetching,
    error,
    refetch,
  };
}
