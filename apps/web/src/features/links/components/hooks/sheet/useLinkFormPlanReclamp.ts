"use client";

import { useEffect, useEffectEvent } from "react";
import type { UseFormReturn } from "react-hook-form";

import {
  linkFeatClampActive,
  linkFeatClampPatch,
  type AdvancedGate,
  type ClampOptions,
} from "@/features/billing";
import type { LinkValues } from "@/features/links/components/types/CreateLinkSheet.defaults";

type PlanLock = { locked: boolean };

type LinkFormPlanReclampOptions = {
  form: UseFormReturn<LinkValues>;
  isOpen: boolean;
  advGate: AdvancedGate;
  clampOptions: ClampOptions;
  locks: {
    notify: PlanLock;
    emailAuthenticated: PlanLock;
    secure: PlanLock;
    screenFencing: PlanLock;
    nda: PlanLock;
    index: PlanLock;
    search: PlanLock;
    slug: PlanLock;
    domain: PlanLock;
  };
  updateInitialValues: () => void;
};

export function useLinkFormPlanReclamp({
  form,
  isOpen,
  advGate,
  clampOptions,
  locks,
  updateInitialValues,
}: LinkFormPlanReclampOptions) {
  const reclamp = useEffectEvent(() => {
    if (!linkFeatClampActive(advGate.isLocked, clampOptions)) return;

    const patch = linkFeatClampPatch(advGate.isLocked, clampOptions);
    let changed = false;
    for (const [key, value] of Object.entries(patch)) {
      const field = key as keyof LinkValues;
      if (!Object.is(form.getValues(field), value)) {
        form.setValue(field, value as LinkValues[typeof field], {
          shouldDirty: false,
          shouldValidate: false,
        });
        changed = true;
      }
    }
    if (changed) updateInitialValues();
  });

  useEffect(() => {
    if (!isOpen || !advGate.dataReady) return;
    if (
      !locks.notify.locked &&
      !locks.emailAuthenticated.locked &&
      !locks.secure.locked &&
      !locks.screenFencing.locked &&
      !locks.nda.locked &&
      !locks.index.locked &&
      !locks.search.locked &&
      !locks.slug.locked &&
      !locks.domain.locked
    ) {
      return;
    }
    reclamp();
  }, [
    isOpen,
    advGate.dataReady,
    locks.notify.locked,
    locks.emailAuthenticated.locked,
    locks.secure.locked,
    locks.screenFencing.locked,
    locks.nda.locked,
    locks.index.locked,
    locks.search.locked,
    locks.slug.locked,
    locks.domain.locked,
  ]);
}
