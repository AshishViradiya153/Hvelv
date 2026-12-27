"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { BOARD_ITEM_STATUSES } from "@/features/datarooms/schemas/board";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import { keepPreviousData } from "@/lib/query/placeholder";
import { getApiTaskSubtasksUrl } from "@/lib/utils/routes/apiRoutes";

type SubtaskDto = {
  id: string;
  title: string;
  status: "OPEN" | "IN_PROGRESS" | "COMPLETE" | "CANCELLED";
  orderIndex: string;
};

export type Subtasks = {
  subtasks: SubtaskDto[];
};

const subtasksSchema = z.object({
  subtasks: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      status: z.enum(BOARD_ITEM_STATUSES),
      orderIndex: z.string(),
    }),
  ),
});

const subtasksResponseSchema = z
  .object({ data: subtasksSchema })
  .transform((v) => v.data);

const EMPTY_SUBTASKS: SubtaskDto[] = [];

export default function useTaskSubtasks({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  dataroomId,
  parentItemId,
  enabled = true,
  includeArchived = false,
}: {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  dataroomId?: string | undefined;
  parentItemId?: string | null | undefined;
  enabled?: boolean | undefined;
  includeArchived?: boolean | undefined;
}): {
  subtasks: SubtaskDto[];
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
    Boolean(parentItemId);

  const key = orgDataKey(
    queryEnabled && dataroomId && parentItemId
      ? getApiTaskSubtasksUrl(
          organizationSlug ?? "",
          dataroomId,
          parentItemId,
          includeArchived,
        )
      : null,
    organizationSlug,
    organizationId,
  );

  const { data, isFetching, error, refetch } = useQuery({
    ...apiQueryOptions<Subtasks>(
      key,
      "hooks/query/content/useTaskSubtasks:key",
      (url, init) => fetcherSchema(url, subtasksResponseSchema, init),
    ),
    placeholderData: keepPreviousData<Subtasks>(key),
  });

  return {
    subtasks: data?.subtasks ?? EMPTY_SUBTASKS,
    isFetching,
    isPending: queryPending(key, data, error),
    error,
    refetch,
    key,
  };
}
