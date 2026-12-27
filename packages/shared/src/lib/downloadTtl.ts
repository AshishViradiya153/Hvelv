/** Bulk-download artifact lifetime. Lives here so the web app and the
 *  BulkDownloadArchive sweep index (packages/db) share one source of truth. */
const DOWNLOAD_TTL_DAYS = 3;
export const DOWNLOAD_TTL_SECONDS = DOWNLOAD_TTL_DAYS * 24 * 60 * 60;
export const DOWNLOAD_TTL_MS = DOWNLOAD_TTL_SECONDS * 1000;
