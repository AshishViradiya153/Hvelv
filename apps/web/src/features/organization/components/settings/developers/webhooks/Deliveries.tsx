/* @license Enterprise */
"use client";

import { useMemo, useState } from "react";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";
import { Badge } from "@hvelv/ui/components/badge";
import { Button } from "@hvelv/ui/components/button";
import { Checkbox } from "@hvelv/ui/components/checkbox";
import { OffsetPagination } from "@hvelv/ui/components/dataTable/pagination";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { RefreshCw, Send, Trash2 } from "@hvelv/ui/components/icons";

import { DeleteDialog } from "@/components/common/DeleteDialog";
import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import useWebhookDeliveries from "@/features/organization/hooks/webhooks/useWebhookDeliveries";
import { readRestErrorBody } from "@/lib/api/clientErrors";
import { orgFetch } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import type { OrgScope } from "@/lib/query/orgScope";

const ALL_TYPES = "__all__";

const deliveryDetailSchema = z.object({
  targetUrl: z.string().nullable(),
  responsePreview: z.string().nullable(),
  responseBodySha256: z.string().nullable(),
  requestBodyPreview: z.string().nullable(),
  requestBodySha256: z.string().nullable(),
  attempts: z.exactOptional(
    z.array(
      z.object({
        attemptNo: z.number(),
        httpStatus: z.number().nullable(),
        error: z.string().nullable(),
        latencyMs: z.number().nullable(),
        startedAt: z.string(),
      }),
    ),
  ),
});

const deliveryDetailEnvelopeSchema = z.object({
  data: deliveryDetailSchema.optional(),
});

type DeliveryDetailData = {
  targetUrl: string | null;
  responsePreview: string | null;
  responseBodySha256: string | null;
  requestBodyPreview: string | null;
  requestBodySha256: string | null;
  attempts?: Array<{
    attemptNo: number;
    httpStatus: number | null;
    error: string | null;
    latencyMs: number | null;
    startedAt: string;
  }>;
};

type ListState = {
  page: number;
  pageSize: number;
  eventType: string;
};

function prettyJson(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export default function Deliveries({
  organizationSlug,
  organizationId,
  webhookId,
}: OrgScope & {
  webhookId: string;
}) {
  const { t } = useLingui();
  const [query, setQuery] = useState<ListState>({
    page: 1,
    pageSize: 10,
    eventType: "",
  });

  const { deliveries, eventTypes, pagination, isPending, error, refetch } =
    useWebhookDeliveries({
      organizationSlug,
      organizationId,
      webhookId,
      page: query.page,
      pageSize: query.pageSize,
      eventType: query.eventType || undefined,
      enabled: Boolean(webhookId),
      onPageReset: () => setQuery((prev) => ({ ...prev, page: 1 })),
    });

  const [detailId, setDetailId] = useState<string | null>(null);
  const detailOpen = Boolean(detailId);
  const [refreshing, setRefreshing] = useState(false);
  const [clearTarget, setClearTarget] = useState<"all" | "selected" | null>(
    null,
  );
  const [sending, setSending] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const selectionScopeKey = `${query.page}|${query.pageSize}|${query.eventType}|${webhookId}`;
  const [prevSelectionScopeKey, setPrevSelectionScopeKey] =
    useState(selectionScopeKey);
  if (selectionScopeKey !== prevSelectionScopeKey) {
    setPrevSelectionScopeKey(selectionScopeKey);
    setSelectedIds([]);
  }

  const detailDelivery = useMemo(
    () => deliveries.find((delivery) => delivery.id === detailId) ?? null,
    [deliveries, detailId],
  );

  const detailQuery = useQuery({
    ...apiQueryOptions<DeliveryDetailData | null>(
      orgDataKey(
        detailId
          ? `/api/v1/webhooks/${webhookId}/deliveries/${detailId}`
          : null,
        organizationSlug,
        organizationId,
      ),
      "webhooks/delivery-detail",
      async (url, init) => {
        const response = await orgFetch(url, init);
        if (!response.ok) return null;
        const parsed = deliveryDetailEnvelopeSchema.safeParse(
          (await response.json()) as unknown,
        );
        return parsed.success ? (parsed.data.data ?? null) : null;
      },
    ),
    enabled: Boolean(detailId && webhookId),
  });
  const detailFull = detailQuery.data ?? null;
  const detailAttempts = detailFull?.attempts ?? [];

  const page = pagination?.page ?? query.page;
  const pageSize = pagination?.pageSize ?? query.pageSize;
  const hasMore = pagination?.hasMore ?? false;

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allSelected =
    deliveries.length > 0 &&
    deliveries.every((delivery) => selectedIdSet.has(delivery.id));
  const someSelected = deliveries.some((delivery) =>
    selectedIdSet.has(delivery.id),
  );

  const toggleDelivery = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((row) => row !== id) : [...prev, id],
    );
  };

  const toggleAll = () => {
    setSelectedIds((prev) => {
      const pageIds = deliveries.map((delivery) => delivery.id);
      const allOnPage = pageIds.every((id) => prev.includes(id));
      return allOnPage
        ? prev.filter((id) => !pageIds.includes(id))
        : [...new Set([...prev, ...pageIds])];
    });
  };

  const clearSelection = () => setSelectedIds([]);

  const deleteDeliveries = async (ids: string[]) => {
    const deleteOperation = (async () => {
      const params = ids.length > 0 ? `?ids=${ids.join(",")}` : "";
      const response = await orgFetch(
        `/api/internal/webhooks/${webhookId}/deliveries${params}`,
        { method: "DELETE" },
      );
      if (!response.ok) {
        const body: unknown = await response.json().catch(() => null);
        throw new Error(
          readRestErrorBody(body, response.status, t`Failed to delete`).message,
        );
      }
    })();
    toast.promise(deleteOperation, {
      loading: t`Deleting...`,
      success: t`Deleted`,
      error: (e) => (e instanceof Error ? e.message : t`Failed to delete`),
    });
    await deleteOperation;
    clearSelection();
    setQuery((prev) => ({ ...prev, page: 1 }));
    await refetch();
  };

  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const result = await refetch();
      if (result.status === "error") {
        toast.error(
          result.error instanceof Error
            ? result.error.message
            : t`Failed to refresh`,
        );
      }
    } finally {
      setRefreshing(false);
    }
  };

  const confirmClear = async () => {
    try {
      await deleteDeliveries(
        clearTarget === "selected" ? [...selectedIdSet] : [],
      );
      return { success: true };
    } catch (e) {
      return {
        success: false,
        error: e instanceof Error ? e.message : t`Failed to delete`,
      };
    }
  };

  const sendTest = async () => {
    if (sending) return;
    setSending(true);
    try {
      const testOperation = (async () => {
        const response = await orgFetch(
          `/api/internal/webhooks/${webhookId}/test`,
          {
            method: "POST",
            headers: { "Idempotency-Key": crypto.randomUUID() },
          },
        );
        if (!response.ok) {
          const body: unknown = await response.json().catch(() => null);
          throw new Error(
            readRestErrorBody(
              body,
              response.status,
              t`Failed to send test event`,
            ).message,
          );
        }
      })();
      toast.promise(testOperation, {
        loading: t`Sending test event...`,
        success: t`Test event queued`,
        error: (e) =>
          e instanceof Error ? e.message : t`Failed to send test event`,
      });
      try {
        await testOperation;
        setQuery((prev) => ({ ...prev, page: 1 }));
        await refetch();
      } catch {
        // The toast already reported the failure.
      }
    } finally {
      setSending(false);
    }
  };

  const replayFailed = async () => {
    if (sending) return;
    setSending(true);
    try {
      const to = new Date();
      const from = new Date(to.getTime() - 90 * 24 * 60 * 60 * 1000);
      const operation = (async () => {
        const response = await orgFetch(
          `/api/internal/webhooks/${webhookId}/replay`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Idempotency-Key": crypto.randomUUID(),
            },
            body: JSON.stringify({
              from: from.toISOString(),
              to: to.toISOString(),
              ...(query.eventType ? { types: [query.eventType] } : {}),
            }),
          },
        );
        if (!response.ok) throw new Error(t`Failed to replay deliveries`);
        const body: unknown = await response.json().catch(() => null);
        const data =
          typeof body === "object" && body !== null && "data" in body
            ? body.data
            : undefined;
        const replayed =
          typeof data === "object" && data !== null && "replayed" in data
            ? data.replayed
            : undefined;
        return typeof replayed === "number" ? replayed : 0;
      })();
      toast.promise(operation, {
        loading: t`Replaying failed deliveries...`,
        success: (count) => t`${count} deliveries re-queued`,
        error: (e) =>
          e instanceof Error ? e.message : t`Failed to replay deliveries`,
      });
      await operation.catch(() => undefined);
      await refetch();
    } finally {
      setSending(false);
    }
  };

  const retryDetail = async () => {
    if (!detailDelivery || sending) return;
    setSending(true);
    try {
      const retryOperation = (async () => {
        const response = await orgFetch(
          `/api/internal/webhooks/${webhookId}/deliveries/${detailDelivery.id}/retry`,
          {
            method: "POST",
            headers: { "Idempotency-Key": crypto.randomUUID() },
          },
        );
        if (!response.ok) {
          const body: unknown = await response.json().catch(() => null);
          throw new Error(
            readRestErrorBody(body, response.status, t`Failed to retry`)
              .message,
          );
        }
      })();
      toast.promise(retryOperation, {
        loading: t`Retrying delivery...`,
        success: t`Delivery re-queued`,
        error: (e) =>
          e instanceof Error ? e.message : t`Failed to retry delivery`,
      });
      try {
        await retryOperation;
        setDetailId(null);
        await refetch();
      } catch {
        // The toast already reported the failure.
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <section
        aria-labelledby="webhook-deliveries-heading"
        className="mt-10 space-y-4"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 shrink-0 space-y-1">
            <h2
              id="webhook-deliveries-heading"
              className="text-foreground text-lg font-semibold tracking-tight"
            >
              {t`Outbound calls`}
            </h2>
          </div>
          <div className="flex min-w-0 shrink-0 flex-nowrap items-center justify-end gap-2 overflow-x-auto">
            <Checkbox
              checked={
                allSelected || (someSelected && "indeterminate") || false
              }
              onCheckedChange={toggleAll}
              disabled={isPending || deliveries.length === 0}
              aria-label={t`Select all`}
            />
            <DropdownSelect
              value={query.eventType || ALL_TYPES}
              placeholder={t`Event type`}
              triggerClassName="w-fit shrink-0 max-w-64"
              options={[
                { value: ALL_TYPES, label: t`All event types` },
                ...eventTypes.map((name) => ({ value: name, label: name })),
              ]}
              onValueChange={(value) => {
                setQuery((prev) => ({
                  ...prev,
                  page: 1,
                  eventType: value === ALL_TYPES ? "" : (value ?? ""),
                }));
              }}
            />

            <Button
              variant="ghost"
              size="sm"
              className="shrink-0 gap-2"
              disabled={isPending || refreshing || sending}
              onClick={refresh}
              icon={<RefreshCw className="h-4 w-4" />}
              text={t`Refresh`}
            />
            <Button
              variant="secondary"
              size="sm"
              className="shrink-0 gap-2"
              disabled={isPending || sending}
              onClick={sendTest}
              icon={<Send className="h-4 w-4" />}
              text={t`Send test`}
            />
            <Button
              variant="secondary"
              size="sm"
              className="shrink-0 gap-2"
              disabled={isPending || sending}
              onClick={() => void replayFailed()}
              icon={<RefreshCw className="h-4 w-4" />}
              text={t`Replay failed`}
            />
            {selectedIdSet.size > 0 ? (
              <Button
                variant="ghost-destructive"
                size="sm"
                className="shrink-0 gap-2"
                disabled={isPending}
                onClick={() => setClearTarget("selected")}
                icon={<Trash2 className="h-4 w-4" />}
                text={
                  <Plural
                    value={selectedIdSet.size}
                    one="Delete # selected"
                    other="Delete # selected"
                  />
                }
              />
            ) : null}
            <Button
              variant="ghost"
              size="sm"
              className="shrink-0"
              disabled={isPending || deliveries.length === 0}
              onClick={() => setClearTarget("all")}
              text={t`Clear`}
            />
          </div>
        </div>

        <div className="border-border overflow-hidden rounded-md border">
          {isPending ? (
            <div className="px-4 py-10">
              <div className="bg-muted mx-auto h-24 max-w-md animate-pulse rounded-lg" />
            </div>
          ) : error ? (
            <div className="text-muted-foreground px-4 py-12 text-center text-sm leading-relaxed">
              <p className="text-foreground font-medium">
                <Trans>Couldn&apos;t load deliveries.</Trans>
              </p>
              <p className="mt-1">
                <Trans>
                  Only owners and admins can view delivery history. Contact an
                  owner if you expected this to work.
                </Trans>
              </p>
            </div>
          ) : deliveries.length === 0 ? (
            <div className="text-muted-foreground px-4 py-12 text-center text-sm leading-relaxed">
              {query.eventType
                ? t`No calls for this event type. Try another type or clear the filter.`
                : t`No outbound calls logged yet. When events match this webhook, each delivery is stored here with its latest HTTP result.`}
            </div>
          ) : (
            <>
              <ul className="divide-border divide-y">
                {deliveries.map((delivery) => {
                  const badge: "default" | "secondary" | "destructive" =
                    delivery.status === "succeeded"
                      ? "default"
                      : delivery.status === "failed"
                        ? "destructive"
                        : "secondary";
                  const stateLabel =
                    delivery.status === "succeeded"
                      ? t`OK`
                      : delivery.status === "failed"
                        ? t`FAILED`
                        : delivery.status === "retrying"
                          ? t`RETRYING`
                          : delivery.status === "running"
                            ? t`RUNNING`
                            : t`PENDING`;

                  return (
                    <li key={delivery.id}>
                      <div className="hover:bg-muted/40 flex flex-col gap-3 px-4 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                        <div className="flex min-w-0 items-start gap-3">
                          <Checkbox
                            checked={selectedIdSet.has(delivery.id)}
                            onCheckedChange={() => toggleDelivery(delivery.id)}
                            aria-label={t`Select delivery`}
                            className="mt-1 shrink-0"
                          />
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex min-w-0 flex-wrap items-center gap-2">
                              <span className="text-foreground truncate font-mono text-sm font-medium">
                                {delivery.eventName}
                              </span>
                              <Badge size="xs" variant={badge}>
                                {stateLabel}
                              </Badge>
                            </div>
                            <div className="text-muted-foreground grid gap-x-8 gap-y-1 text-xs sm:grid-cols-2">
                              <p>
                                <span className="text-muted-foreground/80">
                                  {t`Time`}
                                </span>{" "}
                                <FormattedDateTime
                                  date={delivery.createdAt}
                                  className="text-foreground/90 wrap-break-word"
                                />
                              </p>
                              {delivery.httpStatus ? (
                                <p>
                                  <span className="text-muted-foreground/80">
                                    {t`HTTP`}
                                  </span>{" "}
                                  <span className="text-foreground/90">
                                    {delivery.httpStatus}
                                  </span>
                                </p>
                              ) : null}
                            </div>
                            {delivery.error ? (
                              <p className="text-destructive text-xs leading-snug wrap-break-word">
                                {delivery.error}
                              </p>
                            ) : null}
                          </div>
                        </div>
                        <div className="flex shrink-0 justify-end sm:pl-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setDetailId(delivery.id)}
                            text={t`Details`}
                          />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              <footer className="border-border border-t px-4 py-3">
                <OffsetPagination
                  page={page}
                  pageSize={pageSize}
                  hasMore={hasMore}
                  onPageChange={(nextPage) =>
                    setQuery((prev) => ({ ...prev, page: nextPage }))
                  }
                  onPageSizeChange={(nextPageSize) =>
                    setQuery((prev) => ({
                      ...prev,
                      page: 1,
                      pageSize: nextPageSize,
                    }))
                  }
                />
              </footer>
            </>
          )}
        </div>
      </section>

      <Dialog
        open={detailOpen}
        onOpenChange={(open) => {
          if (!open) setDetailId(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t`Call details`}</DialogTitle>
            <DialogDescription className="sr-only">
              {t`Latest attempt per delivery (response preview from your endpoint).`}
            </DialogDescription>
          </DialogHeader>

          <DialogSection>
            <div className="text-sm font-medium">{t`Event`}</div>
            <p className="text-muted-foreground mt-1 font-mono text-xs">
              {detailDelivery?.eventName ?? "-"}
            </p>
            <p className="text-muted-foreground mt-1 text-xs break-all">
              {t`Target:`}{" "}
              {detailFull?.targetUrl ?? detailDelivery?.targetUrl ?? "-"}
            </p>
          </DialogSection>

          <DialogSection>
            <div className="text-sm font-medium">{t`Response preview`}</div>
            {(detailFull?.responsePreview ??
            detailDelivery?.responsePreview) ? (
              <pre className="bg-muted mt-2 max-h-56 overflow-auto rounded p-2 text-xs whitespace-pre-wrap">
                {detailFull?.responsePreview ??
                  detailDelivery?.responsePreview ??
                  ""}
              </pre>
            ) : (
              <p className="text-muted-foreground mt-2 text-sm">
                {t`No preview stored (bodies are encrypted at rest), or the response was empty.`}
              </p>
            )}
            {(detailFull?.responseBodySha256 ??
            detailDelivery?.responseBodySha256) ? (
              <p className="text-muted-foreground mt-2 font-mono text-xs break-all">
                {t`response sha256:`}{" "}
                {detailFull?.responseBodySha256 ??
                  detailDelivery?.responseBodySha256 ??
                  ""}
              </p>
            ) : null}
          </DialogSection>

          {detailAttempts.length > 0 ? (
            <DialogSection>
              <div className="text-sm font-medium">{t`Attempts`}</div>
              <ul className="mt-2 space-y-1">
                {detailAttempts.map((attempt) => {
                  const latencyMs = attempt.latencyMs;
                  return (
                    <li
                      key={attempt.attemptNo}
                      className="text-muted-foreground flex justify-between gap-3 text-xs"
                    >
                      <span>
                        #{attempt.attemptNo} · {attempt.httpStatus ?? "-"}
                        {latencyMs != null ? t` · ${latencyMs}ms` : ""}
                      </span>
                      <span className="truncate">{attempt.error ?? ""}</span>
                    </li>
                  );
                })}
              </ul>
            </DialogSection>
          ) : null}

          <DialogSection>
            <div className="text-sm font-medium">{t`Request body`}</div>
            {(detailFull?.requestBodyPreview ??
            detailDelivery?.requestBodyPreview) ? (
              <pre className="bg-muted mt-2 max-h-56 overflow-auto rounded p-2 text-xs whitespace-pre-wrap">
                {prettyJson(
                  detailFull?.requestBodyPreview ??
                    detailDelivery?.requestBodyPreview ??
                    "",
                )}
              </pre>
            ) : (
              <p className="text-muted-foreground mt-2 text-sm">
                {t`No preview stored (bodies are encrypted at rest), or the request body was empty.`}
              </p>
            )}
            {(detailFull?.requestBodySha256 ??
            detailDelivery?.requestBodySha256) ? (
              <p className="text-muted-foreground mt-2 font-mono text-xs break-all">
                {t`request sha256:`}{" "}
                {detailFull?.requestBodySha256 ??
                  detailDelivery?.requestBodySha256 ??
                  ""}
              </p>
            ) : null}
            {detailDelivery?.status === "failed" ? (
              <div className="mt-4 flex justify-end">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={sending}
                  onClick={retryDetail}
                  text={t`Retry delivery`}
                />
              </div>
            ) : null}
          </DialogSection>
        </DialogContent>
      </Dialog>
      <DeleteDialog
        isOpen={clearTarget !== null}
        onClose={() => setClearTarget(null)}
        title={
          clearTarget === "selected"
            ? t`Delete selected deliveries`
            : t`Clear delivery history`
        }
        description={
          clearTarget === "selected"
            ? t`This will permanently delete the selected outbound calls. This action cannot be undone.`
            : t`This will permanently delete all logged outbound calls for this webhook. This action cannot be undone.`
        }
        confirmText={t`Type "delete" to confirm.`}
        confirmWord={t`delete`}
        confirmLabel={clearTarget === "selected" ? t`Delete` : t`Clear`}
        onConfirm={confirmClear}
      />
    </>
  );
}
