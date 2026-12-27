/* @license Enterprise */

"use client";

import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";
import type { WebhookDeliveryStatus } from "@hvelv/shared/webhooks/status";

import { isInvalidCursorError, useTableCursor } from "@/features/content";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import { keepPreviousData } from "@/lib/query/placeholder";

type Delivery = {
  id: string;
  eventId: string | null;
  eventName: string;
  status: WebhookDeliveryStatus;
  httpStatus: number | null;
  error: string | null;
  createdAt: string;
  /** List summaries strip bodies/hashes/target (detail endpoint only). */
  requestBodyPreview?: string | null | undefined;
  responsePreview?: string | null | undefined;
  requestBodySha256?: string | null | undefined;
  responseBodySha256?: string | null | undefined;
  targetUrl?: string | null | undefined;
};

type Deliveries = {
  data: Delivery[];
  eventTypes: string[];
  pagination: {
    nextCursor: string | null;
    hasMore: boolean;
  };
};

const DELIVERY_STATUSES = [
  "pending",
  "running",
  "retrying",
  "succeeded",
  "failed",
] as const satisfies readonly Delivery["status"][];

const deliveriesSchema = z.looseObject({
  data: z.array(
    z.looseObject({
      id: z.string(),
      eventId: z.string().nullable(),
      eventName: z.string(),
      status: z.enum(DELIVERY_STATUSES),
      httpStatus: z.number().nullable(),
      error: z.string().nullable(),
      createdAt: z.string(),
      requestBodyPreview: z.string().nullable().optional(),
      responsePreview: z.string().nullable().optional(),
      requestBodySha256: z.string().nullable().optional(),
      responseBodySha256: z.string().nullable().optional(),
      targetUrl: z.string().nullable().optional(),
    }),
  ),
  eventTypes: z.array(z.string()),
  pagination: z.looseObject({
    nextCursor: z.string().nullable(),
    hasMore: z.boolean(),
  }),
});

const EMPTY_DELIVERIES: Delivery[] = [];
const EMPTY_EVENT_TYPES: string[] = [];

/** Numbered paging over the cursor endpoint via the retained page→cursor map. */
export default function useWebhookDeliveries({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  webhookId,
  page = 1,
  pageSize = 10,
  eventType,
  enabled = true,
  onPageReset,
}: {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  webhookId: string;
  page?: number | undefined;
  pageSize?: number | undefined;
  eventType?: string | undefined;
  enabled?: boolean | undefined;
  /** Called when a retained cursor is rejected so the owner can restart at page 1. */
  onPageReset?: (() => void) | undefined;
}) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled =
    enabled && Boolean(organizationSlug || organizationId) && webhookId;

  const { cursorForPage, rememberNextPage, clearCursors } = useTableCursor({
    cursorKey: `whdCursor:${webhookId}`,
    page,
    scopeKey: `${webhookId}|${eventType ?? ""}|${pageSize}`,
  });

  const searchParams = new URLSearchParams({ limit: String(pageSize) });
  if (eventType) {
    searchParams.set("type", eventType);
  }
  const cursor = cursorForPage(page);
  if (cursor) {
    searchParams.set("cursor", cursor);
  }

  const key = orgDataKey(
    queryEnabled
      ? `/api/v1/webhooks/${webhookId}/deliveries?${searchParams.toString()}`
      : null,
    organizationSlug,
    organizationId,
  );

  const { data, error, refetch, isPlaceholderData } = useQuery({
    ...apiQueryOptions<Deliveries>(
      key,
      "hooks/query/content/useWebhookDeliveries:key",
      (url, init) => fetcherSchema(url, deliveriesSchema, init),
    ),
    placeholderData: keepPreviousData(key),
  });

  useEffect(() => {
    if (isPlaceholderData) return;
    rememberNextPage(page, data?.pagination.nextCursor ?? undefined);
  }, [data?.pagination.nextCursor, page, rememberNextPage, isPlaceholderData]);

  const recoveredForRef = useRef<unknown>(null);
  useEffect(() => {
    if (!isInvalidCursorError(error)) return;
    if (recoveredForRef.current === error) return;
    recoveredForRef.current = error;
    void clearCursors();
    onPageReset?.();
  }, [error, clearCursors, onPageReset]);

  return {
    deliveries: data?.data ?? EMPTY_DELIVERIES,
    eventTypes: data?.eventTypes ?? EMPTY_EVENT_TYPES,
    pagination: data
      ? {
          page,
          pageSize,
          hasMore: data.pagination.hasMore,
        }
      : undefined,
    isPending: queryPending(key, data, error),
    error,
    refetch,
  };
}
