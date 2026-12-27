import "server-only";

import { z } from "zod";

import type { Plan as DbPlan, SubStatus } from "@hvelv/db/enums";
import { organizationIdSchema } from "@hvelv/shared/lib/ids";
import {
  MAX_EXTRA_SEATS,
  PLAN_ORDER,
  type Currency,
  type Interval,
  type PlanKey,
  type SyncStatus,
} from "@hvelv/stripe/catalog";

type Equal<Left, Right> =
  // Canonical type-level equality trick: T is required by construction.
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
  (<T>() => T extends Left ? 1 : 2) extends <T>() => T extends Right ? 1 : 2
    ? true
    : false;

// Compile-time drift guards across packages: a new plan/status anywhere fails here.
type _PlanKeysMatch = Equal<PlanKey, DbPlan>;
const _planKeysMatch: _PlanKeysMatch = true;
type _SubStatusesMatch = Equal<SubStatus, SyncStatus>;
const _subStatusesMatch: _SubStatusesMatch = true;
void _planKeysMatch;
void _subStatusesMatch;

/** Tuple checked against the catalog keys; new plan keys fail the build here. */
function planKeysFromCatalog<T extends readonly [PlanKey, ...PlanKey[]]>(
  catalogKeys: readonly PlanKey[],
  expected: T & (Equal<T[number], PlanKey> extends true ? unknown : never),
): T {
  const resolved = catalogKeys.length > 0 ? catalogKeys : expected;
  if (
    resolved.length !== expected.length ||
    resolved.some((key, index) => key !== expected[index])
  ) {
    throw new Error(
      `Plan catalog keys diverge from expected: ${resolved.join(", ")}`,
    );
  }
  // `resolved` was just verified element-wise equal to `expected`, so the
  // caller's tuple is the validated result (no cast needed).
  return expected;
}

const EXPECTED_PLAN_KEYS = [
  "personal",
  "pro",
  "business",
  "businessPlus",
  "advanced",
] as const;

const planKeySchema = z.enum(
  planKeysFromCatalog<typeof EXPECTED_PLAN_KEYS>(
    PLAN_ORDER,
    EXPECTED_PLAN_KEYS,
  ),
);

const billingIntervalSchema = z.enum(["month", "year"] satisfies readonly [
  Interval,
  ...Interval[],
]);

const billingCurrencySchema = z.enum(["usd", "eur"] satisfies readonly [
  Currency,
  ...Currency[],
]);

export const planSelectionSchema = z.object({
  planKey: planKeySchema,
  interval: billingIntervalSchema,
  currency: billingCurrencySchema,
});

export const addSeatSchema = z.object({
  extraSeatQty: z.number().int().min(1).max(MAX_EXTRA_SEATS),
});

/** Explicit seat reduction, including down to zero extra seats. */
export const setSeatSchema = z.object({
  extraSeatQty: z.number().int().min(0).max(MAX_EXTRA_SEATS),
});

export const portalIntentSchema = z.object({
  intent: z.enum(["payment", "cancel", "payment_method_update"]).optional(),
});

export const privateS3SelectionSchema = z.object({
  currency: billingCurrencySchema,
  interval: billingIntervalSchema,
});

export const startTrialSchema = z.object({
  organizationId: organizationIdSchema,
  productPath: z.enum(["document", "dataroom"]),
  planKey: planKeySchema,
  interval: billingIntervalSchema.default("year"),
  currency: billingCurrencySchema.default("usd"),
  idempotencyKey: z.string().min(1).max(256).optional(),
});

export const finishCardSchema = z.object({
  organizationId: organizationIdSchema,
  subscriptionId: z.string().min(1).max(255),
  productPath: z.enum(["document", "dataroom"]).optional(),
});

export type StartTrial = z.infer<typeof startTrialSchema>;
export type FinishCard = z.infer<typeof finishCardSchema>;
