"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";

import { UpgradeDialogSlot } from "@/features/billing/components/UpgradeDialogSlot";
import {
  FEATURE_MIN_PLAN,
  type PlanFeature,
} from "@/features/billing/shared/plans/planUi.ts";
import { useOrgSubscription } from "@/features/organization";

import type { FeatureLock } from "./advancedGateToggle";

type Guard = (onAllow: () => void, hit?: PlanFeature) => void;

export function useAdvancedGate(
  organizationSlug: string,
  hit?: PlanFeature,
  enabled = true,
) {
  const [dialog, setDialog] = useState<{
    open: boolean;
    hit: PlanFeature | undefined;
  }>(() => ({ open: false, hit }));

  const active = enabled && Boolean(organizationSlug);
  const {
    entitlements,
    isPending: subIsPending,
    error: subError,
    subscriptionLoadFailed,
  } = useOrgSubscription({
    organizationSlug,
    enabled: active,
  });

  const subUnknown = Boolean(subError) || subscriptionLoadFailed;
  const dataReady = active && !subIsPending;

  const isLocked = useCallback(
    (feature: PlanFeature) =>
      dataReady && !subUnknown && entitlements?.[feature] !== true,
    [dataReady, subUnknown, entitlements],
  );

  const locked = hit != null && isLocked(hit);

  const guard = useCallback<Guard>(
    (onAllow, nextHit) => {
      const feature = nextHit ?? hit;
      if (!feature || !dataReady) return;
      if (isLocked(feature)) {
        setDialog({ open: true, hit: feature });
        return;
      }
      onAllow();
    },
    [dataReady, hit, isLocked],
  );

  const lockCache = useRef(
    new Map<
      PlanFeature,
      { locked: boolean; ready: boolean; guard: Guard; lock: FeatureLock }
    >(),
  );
  const feature = useCallback(
    (hitFeature: PlanFeature): FeatureLock => {
      const locked = isLocked(hitFeature);
      const cached = lockCache.current.get(hitFeature);
      if (
        cached &&
        cached.locked === locked &&
        cached.ready === dataReady &&
        cached.guard === guard
      ) {
        return cached.lock;
      }
      const next: FeatureLock = {
        locked,
        ready: dataReady,
        guard: (onAllow) => guard(onAllow, hitFeature),
      };
      lockCache.current.set(hitFeature, {
        locked,
        ready: dataReady,
        guard,
        lock: next,
      });
      return next;
    },
    [dataReady, guard, isLocked],
  );

  const onOpenChange = useCallback(
    (open: boolean) => {
      setDialog((prev) => ({
        open,
        hit: open ? prev.hit : hit,
      }));
    },
    [hit],
  );

  const activeHit = dialog.hit ?? hit;
  const LimitDialog: ReactNode =
    active && organizationSlug && activeHit ? (
      <UpgradeDialogSlot
        open={dialog.open}
        onOpenChange={onOpenChange}
        organizationSlug={organizationSlug}
        recPlanKey={FEATURE_MIN_PLAN[activeHit]}
        resource={activeHit}
      />
    ) : null;

  return { locked, dataReady, guard, isLocked, feature, LimitDialog };
}

export type AdvancedGate = ReturnType<typeof useAdvancedGate>;
