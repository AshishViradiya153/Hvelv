import type { PlanKey } from "@hvelv/stripe/catalog";

export type TrialProbe = { planKey: PlanKey; trialEndsAt: string };

/** A trial the server already found for one org. A miss is never encoded. */
export type TrialHint = { organizationId: string; trial: TrialProbe };

/** The hint for this org, or undefined when the client must probe. */
export function trialHintFor(
  hint: TrialHint | undefined,
  organizationId: string,
): TrialProbe | undefined {
  if (hint?.organizationId !== organizationId) return undefined;
  return hint.trial;
}

export type TrialProbeOutcome =
  | { success: true; data: TrialProbe | null }
  | { success: false; error: string };

type RecoverTrialOptions = {
  probe: () => Promise<TrialProbeOutcome>;
  isCancelled: () => boolean;
};

/** Recovers a trial created elsewhere; one probe, since "no trial" is terminal. */
export async function recoverTrial({
  probe,
  isCancelled,
}: RecoverTrialOptions): Promise<TrialProbe | null> {
  if (isCancelled()) return null;
  const result = await probe();
  if (isCancelled()) return null;
  if (!result.success || !result.data) return null;
  return result.data;
}
