"use client";

import { useCallback, useState } from "react";

import {
  clampSeatQty,
  seatBounds,
  seatsDelta,
  totalUsers,
} from "@/features/billing/shared/subscriptions/subscriptionView.ts";
import type { SubView } from "@/features/billing/shared/types";

export function useAddSeats(
  subscription: Pick<SubView, "seats" | "included">,
  loading: boolean,
  onOpenChange: (open: boolean) => void,
) {
  const bounds = seatBounds(subscription);
  const [qty, setQty] = useState(bounds.min);

  const resetQty = useCallback(() => {
    setQty(bounds.min);
  }, [bounds.min]);

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen && loading) return;
      if (nextOpen) resetQty();
      onOpenChange(nextOpen);
    },
    [loading, onOpenChange, resetQty],
  );

  const setClampedQty = useCallback(
    (value: number) => {
      setQty(clampSeatQty(value, bounds.min, bounds.max));
    },
    [bounds.max, bounds.min],
  );

  const addQty = seatsDelta(qty, subscription);
  const nextUsers = totalUsers(subscription.included, qty);

  return {
    qty,
    setQty: setClampedQty,
    ...bounds,
    addQty,
    nextUsers,
    handleOpenChange,
  };
}
