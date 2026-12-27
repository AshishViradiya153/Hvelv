"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import {
  DEFAULT_TASK_BOX_FILTER,
  taskFilterToApi,
  type TaskBoxFilter,
  type TaskRequestAttention,
  type Tasks,
} from "@/features/datarooms/lib";
import { BOARD_ITEM_STATUSES } from "@/features/datarooms/schemas/board";
import { REQUEST_STATUSES } from "@/features/datarooms/schemas/requests";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import { keepPreviousData } from "@/lib/query/placeholder";
import { getApiTasksListUrl } from "@/lib/utils/routes/apiRoutes";

const taskActionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("LINK"),
    linkName: z.string(),
    linkUrl: z.string(),
  }),
  z.object({
    type: z.literal("FILE_DOWNLOAD"),
    documentId: z.string(),
    documentName: z.string(),
  }),
  z.object({
    type: z.literal("FILE_UPLOAD"),
    uploadNodeId: z.string().nullable(),
    uploadFolderName: z.string(),
  }),
]);

const tasksSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      status: z.enum(BOARD_ITEM_STATUSES),
      requestStatus: z.enum(REQUEST_STATUSES).nullable(),
      startAt: z.string().nullable(),
      dueAt: z.string().nullable(),
      orderIndex: z.string(),
      sectionId: z.string().nullable(),
      assignees: z.array(
        z.object({
          userId: z.string(),
          name: z.string().nullable(),
          email: z.string(),
          image: z.string().nullable(),
        }),
      ),
      commentCount: z.number(),
      action: taskActionSchema.nullable(),
    }),
  ),
  total: z.number(),
  pageCount: z.number(),
  servedPage: z.number(),
});

const tasksResponseSchema = z
  .object({ data: tasksSchema })
  .transform((v) => v.data);

const EMPTY_ITEMS: Tasks["items"] = [];

export default function useTasksList({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  dataroomId,
  sectionId,
  unsectioned = false,
  page = 1,
  perPage = 10,
  sort,
  title,
  taskFilter = DEFAULT_TASK_BOX_FILTER,
  attention,
  statuses,
  assignees,
  startFrom,
  startTo,
  dueFrom,
  dueTo,
  actionTypes,
  createdBy,
  enabled = true,
}: {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  dataroomId: string;
  sectionId?: string | undefined;
  unsectioned?: boolean | undefined;
  page?: number | undefined;
  perPage?: number | undefined;
  sort?: string | undefined;
  title?: string | null | undefined;
  taskFilter?: TaskBoxFilter | undefined;
  attention?: TaskRequestAttention | null | undefined;
  statuses?: string | null | undefined;
  assignees?: string | null | undefined;
  startFrom?: string | null | undefined;
  startTo?: string | null | undefined;
  dueFrom?: string | null | undefined;
  dueTo?: string | null | undefined;
  actionTypes?: string | null | undefined;
  createdBy?: string | null | undefined;
  enabled?: boolean | undefined;
}) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled =
    enabled &&
    Boolean(organizationSlug || organizationId) &&
    dataroomId &&
    (unsectioned || sectionId);

  const key = orgDataKey(
    queryEnabled
      ? getApiTasksListUrl(organizationSlug ?? "", dataroomId, {
          sectionId: unsectioned ? undefined : sectionId,
          unsectioned: unsectioned ? "1" : undefined,
          page: String(page),
          perPage: String(perPage),
          sort: sort || undefined,
          title: (typeof title === "string" ? title.trim() : "") || undefined,
          filter: taskFilterToApi(taskFilter),
          attention: attention ?? undefined,
          statuses:
            (typeof statuses === "string" ? statuses.trim() : "") || undefined,
          assignees:
            (typeof assignees === "string" ? assignees.trim() : "") ||
            undefined,
          startFrom:
            (typeof startFrom === "string" ? startFrom.trim() : "") ||
            undefined,
          startTo:
            (typeof startTo === "string" ? startTo.trim() : "") || undefined,
          dueFrom:
            (typeof dueFrom === "string" ? dueFrom.trim() : "") || undefined,
          dueTo: (typeof dueTo === "string" ? dueTo.trim() : "") || undefined,
          actionTypes:
            (typeof actionTypes === "string" ? actionTypes.trim() : "") ||
            undefined,
          createdBy:
            (typeof createdBy === "string" ? createdBy.trim() : "") ||
            undefined,
        })
      : null,
    organizationSlug,
    organizationId,
  );

  const { data, isFetching, isPending, isPlaceholderData } = useQuery({
    ...apiQueryOptions<Tasks>(
      key,
      "features/datarooms/hooks/tasks/useTasksList:key",
      (url, init) => fetcherSchema(url, tasksResponseSchema, init),
    ),
    placeholderData: keepPreviousData<Tasks>(key),
  });

  const hasNoItems = (data?.items.length ?? 0) === 0;

  return {
    items: data?.items ?? EMPTY_ITEMS,
    total: data?.total ?? 0,
    pageCount: data?.pageCount ?? 1,
    servedPage: data?.servedPage,
    isPlaceholderData,
    isPending: Boolean(key) && isPending && hasNoItems,
    isFetching,
  };
}
