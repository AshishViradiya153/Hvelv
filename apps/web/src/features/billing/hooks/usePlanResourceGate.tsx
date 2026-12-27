"use client";

import { useCallback, useState, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";
import { skipToken, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";
import type { PlanKey } from "@hvelv/stripe/catalog";

import { UpgradeDialogSlot } from "@/features/billing/components/UpgradeDialogSlot";
import { PLAN_NAME_MSGS } from "@/features/billing/shared/planNameMsgs.ts";
import {
  atCapacity,
  canUploadFolders,
  docCountScope,
  minPlanForFolderUploads,
  recommendedPlanForDocCap,
  recommendedPlanForRoomCap,
  RESOURCE_MIN_PLAN,
  resourceLimit,
  type PlanMaybe,
  type PlanResource,
} from "@/features/billing/shared/plans/planUi.ts";
import { useRooms } from "@/features/datarooms";
import { useOrgSubscription } from "@/features/organization";
import { fetcherSchema } from "@/lib/fetcher";
import { countEnvelopeSchema, disabledQueryKey } from "@/lib/query/options";
import type { UppyFmSel } from "@/lib/utils/upload/uppyLocale";

type PlanResourceGateOptions = {
  organizationSlug: string;
  resource: PlanResource;
  count: number;
  countIsPending?: boolean | undefined;
  enabled?: boolean | undefined;
  recPlanKey?: PlanKey | undefined;
  planKey?: PlanMaybe | undefined;
  subReady?: boolean | undefined;
};

export function usePlanResourceGate({
  organizationSlug,
  resource,
  count,
  countIsPending = false,
  enabled = true,
  recPlanKey = RESOURCE_MIN_PLAN,
  planKey: planKeyProp,
  subReady: subReadyProp,
}: PlanResourceGateOptions) {
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const fetchSub = enabled && planKeyProp === undefined;
  const {
    subscription,
    isPending: subIsPending,
    error: subError,
    subscriptionLoadFailed,
  } = useOrgSubscription({
    organizationSlug,
    enabled: fetchSub,
  });

  const planKey: PlanMaybe =
    planKeyProp !== undefined ? planKeyProp : subscription?.planKey;
  // A failed read is "unknown", not "zero quota": the server still enforces
  // the real cap.
  const subUnknown = Boolean(subError) || subscriptionLoadFailed;
  const subReady = subReadyProp ?? (!subIsPending && !subUnknown);
  const limit = enabled ? resourceLimit(planKey, resource, subReady) : null;
  const isAtCapacity = enabled && atCapacity(limit, count);
  const dataReady = !enabled || (!subIsPending && !countIsPending);

  const showLimit = useCallback(() => setUpgradeOpen(true), []);

  const guard = useCallback(
    (onAllow: () => void) => {
      if (!dataReady) return;
      if (isAtCapacity) {
        setUpgradeOpen(true);
        return;
      }
      onAllow();
    },
    [isAtCapacity, dataReady],
  );

  const LimitDialog: ReactNode = (
    <UpgradeDialogSlot
      open={upgradeOpen}
      onOpenChange={setUpgradeOpen}
      organizationSlug={organizationSlug}
      recPlanKey={recPlanKey}
      resource={resource}
    />
  );

  return {
    guard,
    atCapacity: isAtCapacity,
    dataReady,
    showLimit,
    recPlanKey,
    LimitDialog,
  };
}

type DocCapOptions = {
  organizationSlug: string;
  dataRoomId?: string | null | undefined;
  enabled?: boolean | undefined;
};

export function useDocCapGate({
  organizationSlug,
  dataRoomId,
  enabled = true,
}: DocCapOptions) {
  const {
    subscription,
    isPending: subIsPending,
    error: subError,
    subscriptionLoadFailed,
  } = useOrgSubscription({
    organizationSlug,
    enabled,
  });
  const planKey = subscription?.planKey;
  const subReady = !subIsPending && !subError && !subscriptionLoadFailed;
  const scope = docCountScope(planKey);
  const gateEnabled = enabled && (scope === "org" || Boolean(dataRoomId));
  const roomId = scope === "dataroom" ? dataRoomId : null;

  const countKey =
    gateEnabled && organizationSlug
      ? orgDataKey(
          roomId
            ? `/api/v1/datarooms/${roomId}/documents/count`
            : `/api/v1/documents/count`,
          organizationSlug,
        )
      : null;

  const { data, error } = useQuery<{ count: number }>({
    queryKey: countKey
      ? [countKey]
      : disabledQueryKey("hooks/billing/usePlanResourceGate:countKey"),
    queryFn: countKey
      ? ({ signal }) => fetcherSchema(countKey, countEnvelopeSchema, { signal })
      : skipToken,
  });

  return usePlanResourceGate({
    organizationSlug,
    resource: "documents",
    count: data?.count ?? 0,
    countIsPending:
      subIsPending || Boolean(countKey && data === undefined && !error),
    enabled: gateEnabled,
    recPlanKey: recommendedPlanForDocCap(planKey),
    planKey,
    subReady,
  });
}

type RoomCapOptions = {
  organizationSlug: string;
  enabled?: boolean | undefined;
};

export function useRoomCapGate({
  organizationSlug,
  enabled = true,
}: RoomCapOptions) {
  const {
    subscription,
    isPending: subIsPending,
    error: subError,
    subscriptionLoadFailed,
  } = useOrgSubscription({
    organizationSlug,
    enabled: enabled && Boolean(organizationSlug),
  });
  const planKey = subscription?.planKey;
  const subReady = !subIsPending && !subError && !subscriptionLoadFailed;

  const { datarooms, isPending: roomsIsPending } = useRooms({
    organizationSlug,
    enabled: enabled && Boolean(organizationSlug),
    isArchived: false,
  });

  return usePlanResourceGate({
    organizationSlug,
    resource: "datarooms",
    count: datarooms.length,
    countIsPending: roomsIsPending,
    enabled: enabled && Boolean(organizationSlug),
    recPlanKey: recommendedPlanForRoomCap(planKey),
    planKey,
    subReady,
  });
}

export type FolderGate = {
  ready: boolean;
  fmMode: (requested: UppyFmSel) => UppyFmSel;
  allowNested: (nested: boolean) => boolean;
  LimitDialog: ReactNode;
};

export function useFolderGate(
  organizationSlug: string,
  options?: { bypass?: boolean | undefined },
): FolderGate {
  const bypass = options?.bypass === true;
  const { t } = useLingui();
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const {
    subscription,
    isPending: subIsPending,
    error: subError,
    subscriptionLoadFailed,
  } = useOrgSubscription({
    organizationSlug,
    enabled: Boolean(organizationSlug) && !bypass,
  });

  const subUnknown = Boolean(subError) || subscriptionLoadFailed;
  const ready = bypass || !subIsPending;
  const allowed =
    bypass || subUnknown || canUploadFolders(subscription?.planKey);

  const fmMode = useCallback(
    (requested: UppyFmSel): UppyFmSel => {
      if (!ready || allowed) return requested;
      return requested === "files_with_import" ? "files_with_import" : "files";
    },
    [allowed, ready],
  );

  const blockFolders = useCallback(() => {
    const folderPlan = t(PLAN_NAME_MSGS[minPlanForFolderUploads()]);
    toast.error(t`Folder upload requires ${folderPlan}`, {
      description: t`You can still upload multiple files, just not folders.`,
    });
    setUpgradeOpen(true);
  }, [t]);

  const allowNested = useCallback(
    (nested: boolean): boolean => {
      if (!nested) return true;
      if (!ready) return false;
      if (allowed) return true;
      blockFolders();
      return false;
    },
    [allowed, blockFolders, ready],
  );

  const LimitDialog: ReactNode =
    !bypass && organizationSlug ? (
      <UpgradeDialogSlot
        open={upgradeOpen}
        onOpenChange={setUpgradeOpen}
        organizationSlug={organizationSlug}
        recPlanKey={RESOURCE_MIN_PLAN}
        resource="folders"
      />
    ) : null;

  return {
    ready,
    fmMode,
    allowNested,
    LimitDialog,
  };
}
