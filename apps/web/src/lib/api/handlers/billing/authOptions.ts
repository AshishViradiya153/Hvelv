/* @license Enterprise */

/** Shared idempotency + throttle contract for billing mutation routes.
 *  These call Stripe: a billing:manage session must not be able to flood
 *  the provider with fresh-key mutations. */
export const billingMutationAuthOptions = {
  requireIdempotencyKey: true,
  processingTtlSeconds: 300,
  rateLimit: {
    bucket: "session:billing:mutate",
    limit: 20,
    windowSeconds: 60,
    failClosed: true,
  },
} as const;
