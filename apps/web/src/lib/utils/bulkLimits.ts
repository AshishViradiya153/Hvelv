/** 500 bounds writes: each item locks a transaction and uncapped requests lock 10k+. */
export const BULK_SELECTION_LIMIT = 500;

export function bulkSelectionLimitError(
  documentCount: number,
  folderCount: number,
): { success: false; error: string } | null {
  if (documentCount + folderCount > BULK_SELECTION_LIMIT) {
    return {
      success: false,
      error: `Select up to ${BULK_SELECTION_LIMIT} items at a time.`,
    };
  }
  return null;
}
