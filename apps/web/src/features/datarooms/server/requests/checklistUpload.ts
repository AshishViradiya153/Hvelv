import "server-only";

import { and, db, desc, eq, inArray, sql } from "@hvelv/db";
import { dataRoomBoardItemSubmission } from "@hvelv/db/schema";

import {
  canViewerUpload,
  effectiveRequestStatus,
  SUBMISSION_STATUSES,
  type RequestStatus,
  type SubmissionStatus,
} from "@/features/datarooms/schemas/requests";
import { loadLinkBoardItem } from "@/features/datarooms/server/requests/loadLinkBoardItem";

export type UploadDestination = {
  itemId: string;
  dataRoomId: string;
  uploadNodeId: string | null;
  requestStatus: RequestStatus;
  title: string;
};

export async function loadUploadTarget(input: {
  boardItemId: string;
  dataRoomId: string;
  linkId: string;
  viewerId?: string | undefined;
}): Promise<
  | { ok: true; target: UploadDestination }
  | { ok: false; code: string; message: string }
> {
  const loaded = await loadLinkBoardItem({
    boardItemId: input.boardItemId,
    dataRoomId: input.dataRoomId,
    linkId: input.linkId,
  });
  if (!loaded.ok) return loaded;

  const item = loaded.item;

  const action = item.dataRoomBoardItemActions[0];
  if (!action || action.type !== "FILE_UPLOAD") {
    return {
      ok: false,
      code: "request_not_upload",
      message: "This request does not accept file uploads.",
    };
  }

  const requestStatus = effectiveRequestStatus(item.requestStatus);

  let latestSubmissionStatus: SubmissionStatus | null = null;
  if (input.viewerId) {
    const latest = await db
      .select({ status: dataRoomBoardItemSubmission.status })
      .from(dataRoomBoardItemSubmission)
      .where(
        and(
          eq(dataRoomBoardItemSubmission.itemId, item.id),
          eq(dataRoomBoardItemSubmission.viewerId, input.viewerId),
          eq(dataRoomBoardItemSubmission.linkId, input.linkId),
          inArray(dataRoomBoardItemSubmission.status, [
            "PENDING_REVIEW",
            "APPROVED",
            "REJECTED",
          ]),
        ),
      )
      // Locked (pending/approved) wins over newer rejected rows: reopen
      // flips an old row back to pending without bumping createdAt.
      .orderBy(
        sql`CASE WHEN ${dataRoomBoardItemSubmission.status} IN ('PENDING_REVIEW', 'APPROVED') THEN 0 ELSE 1 END`,
        desc(dataRoomBoardItemSubmission.createdAt),
        desc(dataRoomBoardItemSubmission.id),
      )
      .limit(1)
      .then((rows) => rows[0] ?? null);
    latestSubmissionStatus =
      latest?.status != null &&
      (SUBMISSION_STATUSES as readonly string[]).includes(latest.status)
        ? latest.status
        : null;
  }

  const act = canViewerUpload({
    requestStatus,
    dueAt: item.dueAt,
    latestSubmissionStatus,
  });
  if (!act.ok) {
    return { ok: false, code: act.code, message: act.message };
  }

  return {
    ok: true,
    target: {
      itemId: item.id,
      dataRoomId: item.dataRoomId,
      uploadNodeId: action.uploadNodeId ?? null,
      requestStatus,
      title: item.title,
    },
  };
}
