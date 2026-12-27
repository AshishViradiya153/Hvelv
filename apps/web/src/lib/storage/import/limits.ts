export const IMPORT_MAX_OBJECTS = 1_000;
export const IMPORT_MAX_TOTAL_BYTES = 40 * 1024 * 1024 * 1024;
export const IMPORT_MAX_OBJECT_BYTES = 40 * 1024 * 1024 * 1024;
export const IMPORT_MAX_PATH_DEPTH = 50;
export const IMPORT_MAX_PATH_LENGTH = 512;
export const IMPORT_LIST_PAGE_SIZE = 200;
export const IMPORT_COPY_CONCURRENCY = 4;
export const IMPORT_META_CONCURRENCY = 16;
export const IMPORT_PROGRESS_WRITE_EVERY = 5;
export const IMPORT_SUMMARY_ITEM_CAP = 50;
export const COPY_OBJECT_MAX_BYTES = 5 * 1024 * 1024 * 1024;
export const COPY_PART_SIZE_BYTES = 64 * 1024 * 1024;
export const COPY_PART_CONCURRENCY = 4;
/** QUEUED/RUNNING imports idle this long are auto-failed (worker task caps at 1h). */
export const IMPORT_STALE_JOB_MS = 2 * 60 * 60 * 1000;
