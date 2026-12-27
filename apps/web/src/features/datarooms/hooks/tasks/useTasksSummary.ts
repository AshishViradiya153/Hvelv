"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import {
  DEFAULT_TASK_BOX_FILTER,
  taskFilterToApi,
  type TaskBoxFilter,
  type TaskRequestAttention,
  type TaskSummary,
} from "@/features/datarooms/lib";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import { keepPreviousData } from "@/lib/query/placeholder";
import { getApiTasksSummaryUrl } from "@/lib/utils/routes/apiRoutes";

const taskSummarySchema = z.object({
  boxCounts: z.object({
    open: z.number(),
    overdue: z.number(),
    complete: z.number(),
    cancelled: z.number(),
    archived: z.number(),
    all: z.number(),
  }),
  total: z.number(),
  sections: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      description: z.string().nullable(),
      orderIndex: z.number(),
      taskCount: z.number(),
    }),
  ),
  unSectionedTaskCount: z.number(),
  awaitingReview: z.number(),
  overdueRequests: z.number(),
});

const taskSummaryResponseSchema = z
  .object({ data: taskSummarySchema })
  .transform((v) => v.data);

const EMPTY_SECTIONS: TaskSummary["sections"] = [];

export default function useTasksSummary({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  dataroomId,
  taskFilter = DEFAULT_TASK_BOX_FILTER,
  attention,
  enabled = true,
}: {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  dataroomId?: string | undefined;
  taskFilter?: TaskBoxFilter | undefined;
  attention?: TaskRequestAttention | null | undefined;
  enabled?: boolean | undefined;
}) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled =
    enabled && Boolean(organizationSlug || organizationId) && dataroomId;

  const key = orgDataKey(
    queryEnabled
      ? getApiTasksSummaryUrl(
          organizationSlug ?? "",
          dataroomId,
          taskFilterToApi(taskFilter),
          attention ?? undefined,
        )
      : null,
    organizationSlug,
    organizationId,
  );

  const { data, isFetching, error } = useQuery({
    ...apiQueryOptions<TaskSummary>(
      key,
      "features/datarooms/hooks/tasks/useTasksSummary:key",
      (url, init) => fetcherSchema(url, taskSummaryResponseSchema, init),
    ),
    placeholderData: keepPreviousData<TaskSummary>(key),
  });

  return {
    boxCounts: data?.boxCounts,
    total: data?.total ?? 0,
    sections: data?.sections ?? EMPTY_SECTIONS,
    unSectionedTaskCount: data?.unSectionedTaskCount ?? 0,
    awaitingReview: data?.awaitingReview ?? 0,
    overdueRequests: data?.overdueRequests ?? 0,
    isPending: queryPending(key, data, error),
    isFetching,
  };
}
