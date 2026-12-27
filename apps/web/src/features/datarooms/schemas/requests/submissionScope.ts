// Supersede set, not the upload-lock set. That is `viewerUploadLocked`
// (PENDING_REVIEW | APPROVED).
import type { BoardItemSubmissionStatus } from "@hvelv/db/enums";

export const SUPERSEDABLE_SUBS = ["PENDING_REVIEW", "REJECTED"] as const;

export type ViewerLink = {
  viewerId: string;
  linkId: string;
};

function sameViewerLink(row: ViewerLink, scope: ViewerLink): boolean {
  return row.viewerId === scope.viewerId && row.linkId === scope.linkId;
}

export function approveSupersedes(
  row: ViewerLink & { id: string },
  scope: ViewerLink & { exceptId: string },
): boolean {
  return row.id !== scope.exceptId && sameViewerLink(row, scope);
}

export function closeSupersedes(
  row: { status: BoardItemSubmissionStatus },
  open: ReadonlySet<BoardItemSubmissionStatus> = new Set(SUPERSEDABLE_SUBS),
): boolean {
  return open.has(row.status);
}
