/** Client-safe credential envelope: AES-256-GCM payload, RSA-OAEP key, header as AAD. */

/** Version marker for the bound envelope; also the first wire segment. */
export const TRANSIT_VERSION = "transit:v2";

/** Real provider keys are 40-64 chars; well under the action schema cap even with the envelope overhead. */
export const MAX_CRED_VALUE_BYTES = 512;

export const ENVELOPE_TTL_SEC = 600;
/** Absolute staleness ceiling; older envelopes are dead regardless of their claimed window. */
export const MAX_ENVELOPE_AGE_SEC = 900;
/** A fresh envelope may claim at most this window; a forged long-lived header cannot pass the tag check. */
export const MAX_ENVELOPE_TTL_SEC = 900;
/** Tolerance for a client clock running ahead of the server. */
export const CLOCK_SKEW_SEC = 60;

const TRANSIT_FIELDS = ["accessKeyId", "secretAccessKey"] as const;
export type TransitField = (typeof TRANSIT_FIELDS)[number];

export type TransitHeader = {
  v: 2;
  /** credential field this envelope carries; blocks slot-swapping */
  k: TransitField;
  /** organization the envelope is bound to */
  o: string;
  /** per-envelope nonce, unique per encryption */
  u: string;
  /** issued-at, epoch seconds */
  t: number;
  /** expires-at, epoch seconds */
  x: number;
};

export type TransitPayload = {
  c: string;
};

function isTransitField(value: unknown): value is TransitField {
  return (
    typeof value === "string" &&
    (TRANSIT_FIELDS as readonly string[]).includes(value)
  );
}

/** Structural check only; returns null so callers map failure onto their own surface. */
export function parseTransitHeader(parsed: unknown): TransitHeader | null {
  if (!parsed || typeof parsed !== "object") return null;
  const h = parsed as Record<string, unknown>;
  if (h["v"] !== 2) return null;
  if (!isTransitField(h["k"])) return null;
  if (typeof h["o"] !== "string" || h["o"]["length"] === 0) return null;
  if (typeof h["u"] !== "string" || h["u"]["length"] < 8) return null;
  if (typeof h["t"] !== "number" || !Number.isFinite(h["t"])) return null;
  if (typeof h["x"] !== "number" || !Number.isFinite(h["x"])) return null;
  return {
    v: 2,
    k: h["k"],
    o: h["o"],
    u: h["u"],
    t: h["t"],
    x: h["x"],
  };
}

export function parseTransitPayload(parsed: unknown): TransitPayload | null {
  if (!parsed || typeof parsed !== "object") return null;
  const p = parsed as Record<string, unknown>;
  if (typeof p["c"] !== "string") return null;
  return { c: p["c"] };
}
