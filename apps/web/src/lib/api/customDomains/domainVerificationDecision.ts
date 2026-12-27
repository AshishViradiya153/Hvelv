/** Shared verification decision mirroring the manual handler: unknown upstream changes nothing,
 * unverified stays, misconfiguration revokes, clean verified grants. */
export type DomainVerificationDecision =
  "grant" | "revoke" | "keep" | "unknown";

export function decideDomainVerification(input: {
  domainError?: boolean | undefined;
  domainVerified?: boolean | undefined;
  verificationVerified?: boolean | undefined;
  configUnknown: boolean;
  misconfigured?: boolean | undefined;
  conflictsNonEmpty?: boolean | undefined;
}): DomainVerificationDecision {
  if (input.domainError) return "unknown";
  // Conflicting DNS records block grant/revoke in the manual handler;
  // the cron must not diverge from that rule.
  if (input.conflictsNonEmpty) return "unknown";
  if (!input.domainVerified) {
    return input.verificationVerified &&
      !input.configUnknown &&
      !input.misconfigured
      ? "grant"
      : "keep";
  }
  if (input.configUnknown) return "unknown";
  return input.misconfigured ? "revoke" : "grant";
}
