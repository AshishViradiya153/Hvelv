/** Shared with the browser so remint cadence tracks the server TTL. */
export const VIEW_ASSET_TTL_SEC = 15 * 60;

/** Fraction of the TTL between proactive remints. Must be < 1. */
const VIEW_ASSET_REMINT_RATIO = 1 / 3;

export const VIEW_ASSET_MINT_INTERVAL_MS = Math.floor(
  VIEW_ASSET_TTL_SEC * 1000 * VIEW_ASSET_REMINT_RATIO,
);
