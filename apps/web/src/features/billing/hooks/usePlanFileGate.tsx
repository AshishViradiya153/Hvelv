"use client";

import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useLingui } from "@lingui/react/macro";
import type { Body, Meta, Uppy } from "@uppy/core";
import { toast } from "sonner";

import type { PlanKey } from "@hvelv/stripe/catalog";

import {
  allPlanExtensions,
  intersectExtensions,
  planExtensions,
  setupPlanFileGate,
} from "@/features/billing";
import { UpgradeDialogSlot } from "@/features/billing/components/UpgradeDialogSlot";
import {
  maxUploadBytes,
  minPlanForUploadBytes,
  RESOURCE_MIN_PLAN,
  type PlanHighlight,
  type PlanMaybe,
} from "@/features/billing/shared/plans/planUi.ts";
import { useOrgSubscription } from "@/features/organization";

type PlanFileGateOptions = {
  organizationSlug?: string | undefined;
  planKey?: PlanMaybe | undefined;
  enabled?: boolean | undefined;
  extraExts?: readonly string[] | null | undefined;
};

export function usePlanFileGate({
  organizationSlug,
  planKey: planKeyProp,
  enabled = true,
  extraExts,
}: PlanFileGateOptions) {
  const { t } = useLingui();
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [recPlanKey, setRecPlanKey] = useState<PlanKey>(RESOURCE_MIN_PLAN);
  const [resource, setResource] = useState<PlanHighlight | undefined>();
  const useBilling = enabled && planKeyProp === undefined;
  const {
    subscription,
    isPending: subIsPending,
    error: subError,
    subscriptionLoadFailed,
  } = useOrgSubscription({
    organizationSlug: organizationSlug ?? "",
    enabled: useBilling && Boolean(organizationSlug),
  });

  const planKey =
    planKeyProp !== undefined ? planKeyProp : subscription?.planKey;
  const ready =
    !enabled ||
    planKeyProp !== undefined ||
    (Boolean(organizationSlug) &&
      !subIsPending &&
      !subError &&
      !subscriptionLoadFailed);

  // Unrestricted until the plan is known, so a pending subscription never blocks
  // a legitimate upload; once known it is authoritative, incl. "no plan".
  const unrestricted = !enabled || !ready;

  const extensions = useMemo(() => {
    if (unrestricted) return allPlanExtensions();
    return intersectExtensions(planExtensions(planKey), extraExts);
  }, [unrestricted, planKey, extraExts]);

  const maxFileSize = unrestricted ? null : maxUploadBytes(planKey);

  const showUpgrade = useCallback(
    (nextRec: PlanKey = RESOURCE_MIN_PLAN, nextResource?: PlanHighlight) => {
      setRecPlanKey(nextRec);
      setResource(nextResource);
      setUpgradeOpen(true);
    },
    [],
  );

  const messages = useMemo(
    () => ({
      singleTitle: t`This file type is not allowed on your plan`,
      singleDescription: t`Upgrade to upload more file types.`,
      batchTitle: (count: number) =>
        t`${count} files were removed - file type not allowed on your plan`,
      batchDescription: t`Other files will continue uploading.`,
    }),
    [t],
  );

  const LimitDialog: ReactNode = organizationSlug ? (
    <UpgradeDialogSlot
      open={upgradeOpen}
      onOpenChange={setUpgradeOpen}
      organizationSlug={organizationSlug}
      recPlanKey={recPlanKey}
      resource={resource}
    />
  ) : null;

  return {
    planKey,
    extensions,
    maxFileSize,
    messages,
    showUpgrade,
    LimitDialog,
  };
}

export type PlanFileGate = ReturnType<typeof usePlanFileGate>;

export function useAttachPlanFileGate<M extends Meta, B extends Body>(
  uppy: Uppy<M, B> | null | undefined,
  gate: PlanFileGate,
) {
  const { extensions, maxFileSize, messages, showUpgrade } = gate;

  useLayoutEffect(() => {
    if (!uppy) return;

    const cleanupTypes = setupPlanFileGate(uppy, {
      extensions,
      mode: "dashboard",
      onUpgrade: showUpgrade,
      onToast: (title, description) => {
        toast.error(title, description ? { description } : undefined);
      },
      messages,
    });

    uppy.setOptions({
      restrictions: {
        ...uppy.opts.restrictions,
        maxFileSize,
      },
    });

    const onRestrictionFailed = (
      file: { size?: number | null | undefined } | undefined,
    ) => {
      if (maxFileSize == null || file?.size == null) return;
      if (file.size <= maxFileSize) return;
      showUpgrade(minPlanForUploadBytes(file.size), "uploadSize");
    };

    uppy.on("restriction-failed", onRestrictionFailed);

    return () => {
      cleanupTypes();
      uppy.off("restriction-failed", onRestrictionFailed);
    };
  }, [uppy, extensions, maxFileSize, messages, showUpgrade]);
}
