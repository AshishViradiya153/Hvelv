"use client";

import { useQuery } from "@tanstack/react-query";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { billingStatusSchema, type BillingStatus } from "@/features/billing";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";

const DEGRADED_RETRY_MS = 15_000;
const TRIAL_END_POLL_MS = 30_000;
const EMPTY_INVOICES: BillingStatus["invoices"] = [];
const EMPTY_INVOICE_YEARS: BillingStatus["invoiceYears"] = [];

interface OrgSubscriptionOptions {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  enabled?: boolean | undefined;
  accessOnly?: boolean | undefined;
  year?: number | undefined;
  /** Invoice cursor page (starting_after); omitted for the first page. */
  cursor?: string | undefined;
}

/** Built with URLSearchParams: appending `&year=` to a path without `?` 404s. */
function buildBillingUrl(
  accessOnly: boolean,
  year?: number,
  cursor?: string | undefined,
): string {
  const params = new URLSearchParams();
  if (accessOnly) params.set("fields", "access");
  if (year) params.set("year", String(year));
  if (cursor) params.set("cursor", cursor);
  const query = params.toString();
  return query ? `/api/billing?${query}` : "/api/billing";
}

export default function useOrgSubscription({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  enabled = true,
  accessOnly = true,
  year,
  cursor,
}: OrgSubscriptionOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled = enabled && Boolean(organizationSlug || organizationId);
  const key = orgDataKey(
    queryEnabled ? buildBillingUrl(accessOnly, year, cursor) : null,
    organizationSlug,
    organizationId,
  );

  const { data, error, refetch } = useQuery({
    ...apiQueryOptions<BillingStatus>(
      key,
      "hooks/query/content/useOrgSubscription:key",
      (url, init) => fetcherSchema(url, billingStatusSchema, init),
    ),
    refetchInterval: (query) => {
      const data = query.state.data;
      if (data?.subscriptionLoadFailed) return DEGRADED_RETRY_MS;
      const sub = data?.subscription;
      if (!sub) return false;
      if (sub.status === "past_due" || sub.status === "unpaid") {
        return TRIAL_END_POLL_MS;
      }
      if (sub.status === "trialing") {
        const endingSoon =
          sub.trialEndsAt != null &&
          new Date(sub.trialEndsAt).getTime() - Date.now() < 60 * 60 * 1000;
        if (endingSoon || data.hasPaymentMethod !== true) {
          return TRIAL_END_POLL_MS;
        }
      }
      return false;
    },
  });

  return {
    subscription: data?.subscription ?? null,
    canManage: data?.canManage ?? false,
    invoices: data?.invoices ?? EMPTY_INVOICES,
    billingEnabled: data?.billingEnabled ?? false,
    entitlements: data?.entitlements ?? null,
    privateS3: data?.privateS3 ?? null,
    hasPaymentMethod: data?.hasPaymentMethod ?? null,
    invoiceYears: data?.invoiceYears ?? EMPTY_INVOICE_YEARS,
    grandfatheredFeatures: data?.grandfatheredFeatures ?? null,
    invoicesHasMore: data?.invoicesHasMore ?? false,
    invoicesNextCursor: data?.invoicesNextCursor ?? null,
    invoiceLoadFailed: data?.invoiceLoadFailed ?? false,
    subscriptionLoadFailed: data?.subscriptionLoadFailed ?? false,
    ready: Boolean(data) || Boolean(error) || !key,
    isPending: Boolean(key && !data && !error),
    error,
    refetch,
  };
}
