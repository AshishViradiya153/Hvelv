import "server-only";

export const UNZIP_MAX_ENTRIES = 10_000;

/** Maximum total uncompressed bytes (zip-bomb guard). */
export const MAX_UNZIP_BYTES = 20 * 1024 * 1024 * 1024;

export const UNZIP_MAX_ENTRY_BYTES = 2 * 1024 * 1024 * 1024;

// Compression-ratio early abort: only judged once this much *output* exists,
// where ratios are meaningful. Absolute byte caps remain the hard bound.
export const UNZIP_MAX_COMPRESSION_RATIO = 1000;
export const UNZIP_RATIO_MIN_OUTPUT_BYTES = 100 * 1024 * 1024;

export const UNZIP_MAX_PATH_DEPTH = 50;

export const UNZIP_MAX_PATH_LENGTH = 400;

export const UNZIP_SUMMARY_ITEM_CAP = 50;

export const UNZIP_PROGRESS_WRITE_EVERY = 5;

// Buffer entries ≤ this size for parallel upload/persist. Memory: PARALLEL_UPLOADS × this.
export const UNZIP_BUFFER_BYTES = 10 * 1024 * 1024;

export const UNZIP_PARALLEL_UPLOADS = 4;

export const UNZIP_META_TIMEOUT_MS = 30 * 1000;

export const UNZIP_CANCEL_POLL_MS = 1000;

/** Cancel-flag poll during extraction (plan phase polls faster). */
export const UNZIP_EXTRACT_CANCEL_POLL_MS = 5000;
