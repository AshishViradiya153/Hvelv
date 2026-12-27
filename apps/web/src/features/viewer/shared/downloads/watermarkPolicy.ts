import { stableStringify } from "@/lib/utils/stableStringify";

type StoredZipWatermark =
  { enabled: false } | { enabled: true; config: unknown };

/** The policy a ZIP download must satisfy now: null when it stays clean
 *  (no watermark, or one applied on view only). */
export function downloadZipWatermarkPolicy<
  T extends { applyOn?: string | undefined },
>(config: T | null): T | null {
  return config && config.applyOn !== "view" ? config : null;
}

/** A stored archive is only served under the watermark policy it was built
 * with: a changed policy must produce a new export, never old bytes. */
export function zipWatermarkPolicyMismatch(args: {
  /** Download watermark config now, or null when downloads stay clean. */
  current: unknown;
  stored: StoredZipWatermark;
}): boolean {
  if (args.current === null) return args.stored.enabled;
  if (!args.stored.enabled) return true;
  // The stored snapshot round-trips through a jsonb column, which does not
  // preserve object key order: compare structurally, never by raw JSON text.
  return stableStringify(args.stored.config) !== stableStringify(args.current);
}
