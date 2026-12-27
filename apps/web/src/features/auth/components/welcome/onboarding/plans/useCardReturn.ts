/* @license Enterprise */

"use client";

import { useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";

import { asOrganizationId } from "@hvelv/shared/lib/ids";
import type { PlanKey } from "@hvelv/stripe/catalog";

import { isTransientCardError, usePlanMsgs } from "@/features/billing";
import { finishCard } from "@/lib/actions/billing";

const ONBOARDING = "/welcome/onboarding";
const RETURN_PARAM = "setup_subscription_id";

const doneIds = new Set<string>();

type CardReturn = {
  planKey: PlanKey;
  productPath: "document" | "dataroom";
  trialDays: number;
  trial: boolean;
};

type CardReturnArgs = {
  organizationId: string | undefined;
  onSuccess: (result: CardReturn) => void | Promise<void>;
};

function clearQuery(router: ReturnType<typeof useRouter>) {
  router.replace(ONBOARDING, { scroll: false });
}

export function useCardReturn({ organizationId, onSuccess }: CardReturnArgs): {
  fromReturn: boolean;
} {
  const router = useRouter();
  const searchParams = useSearchParams();
  const planMessages = usePlanMsgs();
  const subscriptionId = searchParams.get(RETURN_PARAM);
  const rawProductPath = searchParams.get("product_path");
  const productPath =
    rawProductPath === "document" || rawProductPath === "dataroom"
      ? rawProductPath
      : undefined;
  const onSuccessRef = useRef(onSuccess);
  useEffect(() => {
    onSuccessRef.current = onSuccess;
  }, [onSuccess]);

  useEffect(() => {
    if (!subscriptionId || !organizationId) return;

    if (doneIds.has(subscriptionId)) {
      clearQuery(router);
      return;
    }

    const state: { cancelled: boolean } = { cancelled: false };
    const wasCancelled = () => state.cancelled;
    let backoffTimer: number | undefined;

    const run = async () => {
      for (let attempt = 0; attempt < 6; attempt += 1) {
        if (wasCancelled()) return;
        try {
          const result = await finishCard({
            organizationId: asOrganizationId(organizationId),
            subscriptionId,
            productPath,
          });

          if (wasCancelled()) return;

          if (doneIds.has(subscriptionId)) {
            clearQuery(router);
            return;
          }

          if (result.success) {
            await onSuccessRef.current({
              planKey: result.data.planKey,
              productPath: result.data.productPath,
              trialDays: result.data.trialDays,
              trial: result.data.trial,
            });
            doneIds.add(subscriptionId);
            clearQuery(router);
            return;
          }

          if (!isTransientCardError(result.code) || attempt === 5) {
            toast.error(result.error);
            clearQuery(router);
            return;
          }
        } catch {
          if (wasCancelled()) return;
          toast.error(planMessages.cardError);
          clearQuery(router);
          return;
        }

        await new Promise((resolve) => {
          backoffTimer = window.setTimeout(resolve, 500 * (attempt + 1));
        });
      }
    };

    void run();

    return () => {
      state.cancelled = true;
      if (backoffTimer !== undefined) window.clearTimeout(backoffTimer);
    };
  }, [
    organizationId,
    planMessages.cardError,
    productPath,
    router,
    subscriptionId,
  ]);

  return { fromReturn: Boolean(subscriptionId) };
}
