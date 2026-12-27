"use client";

import { useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";
import { Button } from "@hvelv/ui/components/button";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { ApiRequestError } from "@/lib/api/clientErrors";
import { orgFetch } from "@/lib/fetcher";
import { invalidateOrgUrls } from "@/lib/query/invalidation";
import { disabledQueryKey } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";

type DeadLetter = {
  outboxId: string;
  eventName: string;
  attempts: number;
  createdAt: string;
};

/** Relay dead-letter queue: events whose relay attempts were exhausted. */
export function DeadLetters() {
  const { t } = useLingui();
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const { organizationSlug, organizationId } = useOrgQueryIdentity({});
  // Never fetch (or cache) the unscoped URL: with no org identity the key
  // must be the disabled sentinel, not a shared `[null]` entry.
  const scopedKey = orgDataKey(
    "/api/v1/webhooks/dead-letters?limit=20",
    organizationSlug,
    organizationId,
  );
  const { data, error } = useQuery({
    queryKey: scopedKey
      ? [scopedKey, t]
      : [...disabledQueryKey("organization/webhooks/dead-letters"), t],
    enabled: scopedKey !== null,
    queryFn: async ({ signal }) => {
      const response = await orgFetch(
        `/api/v1/webhooks/dead-letters?limit=20`,
        { signal },
      );
      if (!response.ok) {
        throw new ApiRequestError({
          message: t`Failed to load dead letters`,
          status: response.status,
        });
      }
      const body: unknown = await response.json();
      const data =
        typeof body === "object" && body !== null && "data" in body
          ? body.data
          : undefined;
      return Array.isArray(data)
        ? data.filter((entry: unknown): entry is DeadLetter => {
            if (typeof entry !== "object" || entry === null) return false;
            const record = entry as Record<string, unknown>;
            return (
              typeof record["outboxId"] === "string" &&
              typeof record["eventName"] === "string" &&
              typeof record["attempts"] === "number" &&
              typeof record["createdAt"] === "string"
            );
          })
        : [];
    },
  });
  const rows = data ?? [];

  const requeue = async (outboxId: string) => {
    setBusyId(outboxId);
    try {
      const response = await orgFetch(
        `/api/internal/webhooks/dead-letters/${outboxId}/requeue`,
        {
          method: "POST",
          headers: { "Idempotency-Key": crypto.randomUUID() },
        },
      );
      if (!response.ok) throw new Error(t`Failed to requeue`);
      toast.success(t`Event re-queued`);
      void invalidateOrgUrls(
        "/api/v1/webhooks/dead-letters",
        organizationSlug ?? "",
        queryClient,
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t`Failed to requeue`,
      );
    } finally {
      setBusyId(null);
    }
  };

  if (error) {
    return (
      <p className="text-destructive mt-6 text-sm">
        <Trans>Couldn&apos;t load the dead-letter queue.</Trans>
      </p>
    );
  }
  if (rows.length === 0) return null;

  return (
    <section
      aria-labelledby="webhook-dead-letters-heading"
      className="mt-10 space-y-3"
    >
      <h2
        id="webhook-dead-letters-heading"
        className="text-foreground text-lg font-semibold tracking-tight"
      >
        <Trans>Dead-letter queue</Trans>
      </h2>
      <p className="text-muted-foreground text-sm">
        <Trans>
          Events whose relay attempts were exhausted. Re-queue to try delivery
          again.
        </Trans>
      </p>
      <div className="border-border overflow-hidden rounded-md border">
        <ul className="divide-border divide-y">
          {rows.map((row) => (
            <li
              key={row.outboxId}
              className="flex items-center justify-between gap-3 px-4 py-3"
            >
              <div className="min-w-0 space-y-1">
                <p className="truncate font-mono text-sm font-medium">
                  {row.eventName}
                </p>
                <p className="text-muted-foreground text-xs">
                  {row.attempts} <Trans>attempts</Trans> ·{" "}
                  <FormattedDateTime date={row.createdAt} />
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                disabled={busyId === row.outboxId}
                loading={busyId === row.outboxId}
                onClick={() => void requeue(row.outboxId)}
                text={t`Re-queue`}
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
