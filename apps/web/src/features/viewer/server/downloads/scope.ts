/** Every value BulkDownloadArchive.scopeType can hold; the column is text,
 * so readers still tolerate unknown values. */
export const DOWNLOAD_SCOPE_TYPES = [
  "LIBRARY_FOLDER",
  "PERSONAL_FOLDER",
  "DATAROOM_FOLDER",
  "DATAROOM",
  "SINGLE",
  "CONTACTS_EXPORT",
] as const;

export type DownloadScopeType = (typeof DOWNLOAD_SCOPE_TYPES)[number];

/** Runtime parse for values read from the text column. */
export function isDownloadScopeType(
  value: string | null | undefined,
): value is DownloadScopeType {
  return (
    value != null && (DOWNLOAD_SCOPE_TYPES as readonly string[]).includes(value)
  );
}
