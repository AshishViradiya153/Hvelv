import { and, eq, isNull, lte, or, type SQL } from "@hvelv/db";
import { WebhookOutbox } from "@hvelv/db/schema";

/** Claimable: pending, and unclaimed, expired, or held by the sweep claim handed to this run. */
export function relayClaimableWhere(args: {
  outboxId: string;
  now: Date;
  sweepClaimId?: string | undefined;
}): SQL {
  return and(
    eq(WebhookOutbox.id, args.outboxId),
    isNull(WebhookOutbox.relayedAt),
    isNull(WebhookOutbox.deadLetteredAt),
    or(
      isNull(WebhookOutbox.claimedUntil),
      lte(WebhookOutbox.claimedUntil, args.now),
      ...(args.sweepClaimId
        ? [eq(WebhookOutbox.claimedBy, args.sweepClaimId)]
        : []),
    ),
  ) as SQL;
}
