/** Processing claim budget shared by processing tasks and the manual retry action. */
export const MAX_PROCESSING_ATTEMPTS = 9;

/** Abandoned PROCESSING claims can be reclaimed after this long. */
export const PROCESSING_LEASE_MS = 60 * 60 * 1000;
