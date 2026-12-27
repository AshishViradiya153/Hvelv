import { bulkSelectionLimitError } from "@/lib/utils/bulkLimits";

export const dedupeIds = (ids?: readonly string[] | null): string[] =>
  ids?.length ? [...new Set(ids)] : [];

export const dedupeBulk = (p: {
  documentIds?: readonly string[] | null | undefined;
  folderIds?: readonly string[] | null | undefined;
}) => ({
  uniqueDocumentIds: dedupeIds(p.documentIds),
  uniqueFolderIds: dedupeIds(p.folderIds),
});

export function checkBulkLimit(
  documentIds: readonly string[],
  folderIds: readonly string[],
) {
  return bulkSelectionLimitError(documentIds.length, folderIds.length);
}
