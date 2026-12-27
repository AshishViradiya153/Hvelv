/** The setup-intent webhook can arrive before finishCard persists the subscription id. */
export function resolveSetupSubscriptionId(
  persistedId: string | null | undefined,
  subscriptions: ReadonlyArray<{ id: string; status: string }>,
): string | null {
  if (persistedId) return persistedId;
  return (
    subscriptions.find(
      (sub) => sub.status === "trialing" || sub.status === "incomplete",
    )?.id ?? null
  );
}
