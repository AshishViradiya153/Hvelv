import "server-only";

import { getDocumentTypeFlags, NOT_MEASURED } from "@/features/analytics";
import { type CollectUpload } from "@/features/analytics/server";
import { contentKey, type ViewerContentType } from "@/features/viewer/server";

import {
  type ContentDurations,
  type GroupRow,
  type RawGroupRow,
} from "./shared";

export interface ViewerVisit {
  id: string;
  contentName: string;
  contentId: string;
  contentType: ViewerContentType;
  viewDurationTotal: number;
  viewedAt: Date;
  downloadedAt: Date | null;
  viewCount: number;
  uploadCount: number;
  uploads: CollectUpload[];
  documentType: string | null;
  documentContentType: string | null;
  documentPageCount: number | null;
}

export interface ViewerVisits {
  visits: ViewerVisit[];
  /** Matching rows; omitted when the page was read without a count. */
  total?: number | undefined;
  /** Pages at the requested size; omitted with `total`. */
  pageCount?: number | undefined;
  durationsIncomplete?: boolean | undefined;
  /** Duration sort refused to rank a capped subset; narrow the filters. */
  durationSortTruncated?: boolean | undefined;
  /** Keyset position for the next page, in the default order. */
  nextCursor?: string | undefined;
}

function isViewerContentType(value: string): value is ViewerContentType {
  return value === "document" || value === "dataroom" || value === "collect";
}

function isMediaContent(row: GroupRow): boolean {
  return getDocumentTypeFlags(row.documentType, row.documentContentType)
    .isAudioOrVideo;
}

function toGroupRow(row: RawGroupRow): GroupRow | null {
  if (!row.contentType || !isViewerContentType(row.contentType)) return null;
  if (row.contentId === null || row.contentName === null) return null;
  const lastViewedAt = row.lastViewedAt ? new Date(row.lastViewedAt) : null;
  if (!lastViewedAt || Number.isNaN(lastViewedAt.getTime())) return null;
  return {
    contentType: row.contentType,
    contentId: row.contentId,
    contentName: row.contentName,
    viewCount: Number(row.viewCount ?? 0),
    lastViewedAt,
    downloadedAt: row.downloadedAt,
    documentType: row.documentType,
    documentContentType: row.documentContentType,
    documentPageCount: row.documentPageCount,
  };
}

export function toGroupRows(rows: RawGroupRow[]): GroupRow[] {
  return rows.flatMap((row) => toGroupRow(row) ?? []);
}

export function toVisits(rows: GroupRow[]): ViewerVisit[] {
  return rows.map((row) => ({
    id: contentKey(row.contentType, row.contentId),
    contentName: row.contentName,
    contentId: row.contentId,
    contentType: row.contentType,
    viewDurationTotal: NOT_MEASURED,
    viewedAt: row.lastViewedAt,
    downloadedAt: row.downloadedAt ? new Date(row.downloadedAt) : null,
    viewCount: row.viewCount,
    uploadCount: 0,
    uploads: [],
    documentType: row.documentType,
    documentContentType: row.documentContentType,
    documentPageCount: row.documentPageCount,
  }));
}

export function mediaDocumentIds(rows: GroupRow[]): Set<string> {
  return new Set(
    rows
      .filter((row) => row.contentType === "document" && isMediaContent(row))
      .map((row) => row.contentId),
  );
}

export function documentIds(rows: GroupRow[]): string[] {
  return [
    ...new Set(
      rows
        .filter((row) => row.contentType === "document")
        .map((row) => row.contentId),
    ),
  ];
}

export function hydrateDurations(
  visits: ViewerVisit[],
  durations: ContentDurations,
  media: Set<string>,
): ViewerVisit[] {
  return visits.map((visit) => {
    if (visit.contentType !== "document") return visit;
    const isMedia = media.has(visit.contentId);
    const incomplete = isMedia
      ? durations.mediaIncomplete
      : durations.pageIncomplete;
    return {
      ...visit,
      viewDurationTotal: incomplete
        ? NOT_MEASURED
        : ((isMedia ? durations.media : durations.page).get(visit.contentId) ??
          NOT_MEASURED),
    };
  });
}

export function incompleteFlag(
  durations: ContentDurations,
  capped = false,
): {
  durationsIncomplete?: true | undefined;
} {
  return capped || durations.pageIncomplete || durations.mediaIncomplete
    ? { durationsIncomplete: true }
    : {};
}
