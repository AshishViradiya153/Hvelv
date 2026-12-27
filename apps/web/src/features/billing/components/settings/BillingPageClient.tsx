/* @license Enterprise */

"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { parseAsInteger, useQueryState } from "nuqs";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { ORGS_QUERY_KEY } from "@hvelv/shared/lib/orgSlugResolution";

import { PageLayout, ScaffoldContainer } from "@/components/layouts";
import { BillingTab } from "@/features/billing/components/settings/BillingTab";
import { useBillingMsgs } from "@/features/billing/components/settings/useBillingMsgs";
import { syncBillingFromStripe } from "@/features/billing/shared/billingClient.ts";
import type { InvoiceView } from "@/features/billing/shared/types";
import { useOrgIdentity, useOrgSubscription } from "@/features/organization";
import { getQueryClient } from "@/lib/query/client";
import { invalidateKey, invalidateOrgUrls } from "@/lib/query/invalidation";

export function BillingPageClient() {
  return (
    <Suspense fallback={null}>
      <SettingsBillingPageContent />
    </Suspense>
  );
}

function SettingsBillingPageContent() {
  const messages = useBillingMsgs();
  const { i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const params = useParams();
  const searchParams = useSearchParams();
  const organizationSlug = String(params["slug"]);
  const { organization } = useOrgIdentity();
  const handledStripeReturn = useRef(false);
  const [selectedYear] = useQueryState("year", {
    ...parseAsInteger,
    defaultValue: new Date().getUTCFullYear(),
  });
  // Invoice cursor chain keyed by year; derived during render.
  const [cursorState, setCursorState] = useState<{
    year: number;
    cursors: string[];
  }>({ year: selectedYear, cursors: [] });
  if (cursorState.year !== selectedYear) {
    setCursorState({ year: selectedYear, cursors: [] });
  }
  const invoiceCursors =
    cursorState.year === selectedYear ? cursorState.cursors : [];
  const invoiceCursor = invoiceCursors[invoiceCursors.length - 1];

  const {
    subscription,
    canManage,
    invoices,
    invoiceYears,
    grandfatheredFeatures,
    invoicesHasMore,
    invoicesNextCursor,
    billingEnabled,
    hasPaymentMethod,
    invoiceLoadFailed,
    subscriptionLoadFailed,
    isPending,
    error,
    refetch,
  } = useOrgSubscription({
    organizationSlug,
    accessOnly: false,
    year: selectedYear,
    cursor: invoiceCursor,
  });

  // Accumulate cursor pages for the current year, deduped by id.
  const invoicePageKey = `${selectedYear}|${invoiceCursor ?? ""}`;
  const [pageState, setPageState] = useState<{
    key: string;
    invoices: InvoiceView[];
  }>({ key: invoicePageKey, invoices: [] });
  if (pageState.key !== invoicePageKey) {
    setPageState({
      key: invoicePageKey,
      invoices: invoiceCursor ? pageState.invoices : invoices,
    });
  } else if (
    invoices.length > 0 &&
    invoices.some((invoice) => {
      const prev = pageState.invoices.find((p) => p.id === invoice.id);
      return (
        !prev ||
        prev.status !== invoice.status ||
        prev.amountPaid !== invoice.amountPaid
      );
    })
  ) {
    // Incoming page wins for known ids (status/amount refresh), appends new.
    const incomingById = new Map(
      invoices.map((invoice) => [invoice.id, invoice]),
    );
    const base = invoiceCursor ? pageState.invoices : [];
    setPageState({
      key: pageState.key,
      invoices: [
        ...base.map((prev) => incomingById.get(prev.id) ?? prev),
        ...invoices.filter(
          (invoice) => !base.some((prev) => prev.id === invoice.id),
        ),
      ],
    });
  }
  const accumulatedInvoices =
    pageState.key === invoicePageKey ? pageState.invoices : invoices;

  const loadMoreInvoices = useCallback(() => {
    if (invoicesNextCursor) {
      setCursorState((prev) => ({
        year: selectedYear,
        cursors: [
          ...(prev.year === selectedYear ? prev.cursors : []),
          invoicesNextCursor,
        ],
      }));
    }
  }, [invoicesNextCursor, selectedYear]);

  const refresh = useCallback(() => {
    void refetch();
    void invalidateKey(ORGS_QUERY_KEY);
    // Invalidate the billing tree so upgrades unlock gates immediately.
    void invalidateOrgUrls("/api/billing", organizationSlug);
    // Proration estimates depend on live seats and subscription state.
    void getQueryClient().invalidateQueries({
      queryKey: ["plan-update-preview"],
    });
  }, [organizationSlug, refetch]);

  const clearStripeReturnParams = useCallback(() => {
    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.delete("checkout");
    nextParams.delete("portal");
    const query = nextParams.toString();
    const path = query
      ? `/organization/${organizationSlug}/settings/billing?${query}`
      : `/organization/${organizationSlug}/settings/billing`;
    window.history.replaceState(null, "", path);
  }, [organizationSlug, searchParams]);

  const returnContext = useRef({
    clear: clearStripeReturnParams,
    refetch,
    billingEnabled,
    searchParams,
    subscription,
  });
  useLayoutEffect(() => {
    returnContext.current = {
      clear: clearStripeReturnParams,
      refetch,
      billingEnabled,
      searchParams,
      subscription,
    };
  }, [
    clearStripeReturnParams,
    refetch,
    billingEnabled,
    searchParams,
    subscription,
  ]);

  useEffect(() => {
    if (isPending) return;

    const checkout = returnContext.current.searchParams.get("checkout");
    const portal = returnContext.current.searchParams.get("portal");
    const shouldHandle =
      checkout === "success" || checkout === "cancel" || portal === "return";

    if (!shouldHandle || handledStripeReturn.current) return;

    handledStripeReturn.current = true;

    if (checkout === "success") {
      const TOAST_ID = "checkout-sync";
      const MAX_ATTEMPTS = 15;
      let attempts = 0;
      let timer: number | undefined;

      const baseline = returnContext.current.subscription;
      toast.loading(messages.checkoutSyncing, { id: TOAST_ID });
      void invalidateKey(ORGS_QUERY_KEY);

      const finish = (timedOut: boolean) => {
        toast.dismiss(TOAST_ID);
        if (timedOut) {
          toast.info(messages.checkoutSyncTimeout);
        } else {
          toast.success(messages.checkoutSuccess);
          void invalidateKey(ORGS_QUERY_KEY);
        }
        returnContext.current.clear();
      };

      const poll = () => {
        if (attempts >= MAX_ATTEMPTS) {
          // Reconcile from Stripe once before judging checkout state.
          void syncBillingFromStripe(tr)
            .catch(() => false)
            .then(() => returnContext.current.refetch())
            .then((result) => {
              const sub = result.data?.subscription;
              const usable =
                (sub?.status === "active" || sub?.status === "trialing") &&
                Boolean(sub.stripeSubId);
              finish(!usable);
            })
            .catch(() => finish(true));
          return;
        }
        attempts += 1;
        void returnContext.current.refetch().then((result) => {
          const sub = result.data?.subscription;
          const changed =
            sub != null &&
            (sub.status !== baseline?.status ||
              sub.planKey !== baseline.planKey ||
              sub.interval !== baseline.interval ||
              sub.stripeSubId !== baseline.stripeSubId ||
              sub.nextPlanKey !== baseline.nextPlanKey ||
              sub.nextInterval !== baseline.nextInterval ||
              sub.nextPhaseStart !== baseline.nextPhaseStart);
          const usable = sub?.status === "active" || sub?.status === "trialing";
          // Webhook may pre-empt the poll; a usable sub after polling is success.
          const alreadyLanded =
            attempts >= 2 && usable && Boolean(sub.stripeSubId);
          if ((changed && usable) || alreadyLanded) {
            finish(false);
            return;
          }
          timer = window.setTimeout(poll, 2_000);
        });
      };

      timer = window.setTimeout(poll, 2_000);
      return () => {
        if (timer !== undefined) window.clearTimeout(timer);
        toast.dismiss(TOAST_ID);
      };
    }

    if (checkout === "cancel") {
      toast.info(messages.checkoutCanceled);
      returnContext.current.clear();
      return;
    }

    if (portal === "return") {
      if (!returnContext.current.billingEnabled) {
        refresh();
        returnContext.current.clear();
        return;
      }

      // Portal return: re-sync from Stripe before judging state.
      void syncBillingFromStripe(tr)
        .catch(() => false)
        .finally(() => {
          refresh();
          returnContext.current.clear();
        });
    }
    return undefined;
  }, [
    isPending,
    messages.checkoutCanceled,
    messages.checkoutSuccess,
    messages.checkoutSyncTimeout,
    messages.checkoutSyncing,
    refresh,
    tr,
  ]);

  return (
    <PageLayout
      title={messages.pageTitle}
      subtitle={messages.pageSubtitle}
      scaffoldSectionClassName="w-full pt-2 pb-6"
      size="small"
    >
      <ScaffoldContainer size="small">
        <BillingTab
          subscription={subscription}
          loading={isPending}
          error={error}
          canManage={canManage}
          onRetry={refresh}
          organizationId={organization?.id}
          invoices={accumulatedInvoices}
          invoiceYears={invoiceYears}
          grandfatheredFeatures={grandfatheredFeatures}
          invoicesHasMore={invoicesHasMore}
          onLoadMoreInvoices={loadMoreInvoices}
          invoiceLoadFailed={invoiceLoadFailed}
          subscriptionLoadFailed={subscriptionLoadFailed}
          billingEnabled={billingEnabled}
          hasPaymentMethod={hasPaymentMethod}
          onSubChanged={refresh}
        />
      </ScaffoldContainer>
    </PageLayout>
  );
}
