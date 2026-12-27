export interface DocumentTypeFlags {
  isNotion: boolean;
  isLink: boolean;
  isImage: boolean;
  isSpreadsheet: boolean;
  isAudioOrVideo: boolean;
}

export function completionCount(
  flags: DocumentTypeFlags,
  sheetNames: string[] | null | undefined,
  versionPageCount: number | null | undefined,
  documentPageCount: number | null | undefined,
): number {
  if (flags.isSpreadsheet && sheetNames && sheetNames.length > 0) {
    return sheetNames.length;
  }
  if (flags.isSpreadsheet) {
    return 1;
  }
  if (flags.isNotion || flags.isLink || flags.isImage) {
    return 1;
  }
  return versionPageCount ?? documentPageCount ?? 0;
}

export function completionPct(
  uniquePagesViewed: number,
  totalCount: number,
): number {
  if (totalCount === 0) return 0;
  return Math.round(Math.min(100, (uniquePagesViewed / totalCount) * 100));
}
