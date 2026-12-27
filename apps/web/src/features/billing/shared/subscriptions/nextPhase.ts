import {
  addonPriceForPriceId,
  catalogPriceForPriceId,
  getPlanCatalog,
  type Interval,
  type PlanKey,
} from "@hvelv/stripe/catalog";

/** Structural view of a persisted schedule phase. */
export type SchedulePhaseLike = {
  start_date: number;
  end_date: number | null;
  items: Array<{ price: string; quantity?: number | undefined }>;
};

/** The pending (second) phase, resolved against the sellable catalog. */
export type NextPhaseView = {
  nextPlanKey: PlanKey | null;
  nextInterval: Interval | null;
  nextExtraSeatQty: number;
  /** Total seats after the phase applies; null off-catalog. */
  nextSeats: number | null;
  /** Whether the pending phase still carries the Private S3 add-on. */
  nextHasPrivateS3: boolean;
  nextPhaseStart: string;
};

/** Upcoming state from `phases[1]`; off-catalog next price → null plan fields. */
export function deriveNextPhase(
  phases: readonly SchedulePhaseLike[] | null | undefined,
): NextPhaseView | null {
  const next = phases?.[1];
  if (!next) return null;

  let nextPlanKey: PlanKey | null = null;
  let nextInterval: Interval | null = null;
  let nextExtraSeatQty = 0;
  let nextHasPrivateS3 = false;

  for (const item of next.items) {
    const ref = catalogPriceForPriceId(item.price);
    if (ref?.kind === "plan") {
      nextPlanKey = ref.planKey;
      nextInterval = ref.interval;
    } else if (ref?.kind === "extraUser") {
      nextExtraSeatQty = item.quantity ?? 0;
    } else if (addonPriceForPriceId(item.price) !== null) {
      nextHasPrivateS3 = true;
    }
  }

  return {
    nextPlanKey,
    nextInterval,
    nextExtraSeatQty,
    nextHasPrivateS3,
    nextSeats: nextPlanKey
      ? getPlanCatalog(nextPlanKey).includedSeats + nextExtraSeatQty
      : null,
    nextPhaseStart: new Date(next.start_date * 1000).toISOString(),
  };
}
