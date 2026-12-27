"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import { getApiTaskCommentsUrl } from "@/lib/utils/routes/apiRoutes";

export type TaskComment = {
  id: string;
  body: string;
  createdAt: string;
  updatedAt: string;
  userId: string | null;
  user: {
    id: string;
    name: string | null;
    email: string;
    image: string | null;
  } | null;
};

export type CommentsState = {
  comments: TaskComment[];
};

const commentsStateSchema = z.object({
  comments: z.array(
    z.object({
      id: z.string(),
      body: z.string(),
      createdAt: z.string(),
      updatedAt: z.string(),
      userId: z.string().nullable(),
      user: z
        .object({
          id: z.string(),
          name: z.string().nullable(),
          email: z.string(),
          image: z.string().nullable(),
        })
        .nullable(),
    }),
  ),
});

const commentsStateResponseSchema = z
  .object({ data: commentsStateSchema })
  .transform((v) => v.data);

const EMPTY_COMMENTS: TaskComment[] = [];

export default function useTaskComments({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  dataroomId,
  itemId,
  enabled = true,
}: {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  dataroomId?: string | undefined;
  itemId?: string | null | undefined;
  enabled?: boolean | undefined;
}): {
  comments: TaskComment[];
  isFetching: boolean;
  isPending: boolean;
  error: unknown;
  refetch: () => Promise<unknown>;
  key: string | null;
} {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled =
    enabled &&
    Boolean(organizationSlug || organizationId) &&
    Boolean(dataroomId) &&
    Boolean(itemId);

  const key = orgDataKey(
    queryEnabled && dataroomId && itemId
      ? getApiTaskCommentsUrl(organizationSlug ?? "", dataroomId, itemId)
      : null,
    organizationSlug,
    organizationId,
  );

  const { data, isFetching, error, refetch } = useQuery({
    ...apiQueryOptions<CommentsState>(
      key,
      "hooks/query/content/useTaskComments:key",
      (url, init) => fetcherSchema(url, commentsStateResponseSchema, init),
    ),
  });

  return {
    comments: data?.comments ?? EMPTY_COMMENTS,
    isFetching,
    isPending: queryPending(key, data, error),
    error,
    refetch,
    key,
  };
}
