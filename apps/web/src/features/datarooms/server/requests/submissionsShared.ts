import "server-only";

import { and, eq, inArray, isNull, ne, type DbOrTx } from "@hvelv/db";
import {
  dataRoom,
  dataRoomBoardItem,
  dataRoomBoardItemSubmission,
} from "@hvelv/db/schema";

import {
  SUPERSEDABLE_SUBS,
  type SubmissionStatus,
} from "@/features/datarooms/schemas/requests";
import { andAll } from "@/lib/db/sqlPredicates";

import { type LockedEntry, type SupersedeScope } from "./shared";

export type Submission = {
  id: string;
  itemId: string;
  documentId: string;
  status: SubmissionStatus;
};

export async function supersedeOpen(
  tx: DbOrTx,
  itemId: string,
  scope: SupersedeScope,
  exceptId?: string,
  winningId?: string,
): Promise<string[]> {
  const filters = [
    eq(dataRoomBoardItemSubmission.itemId, itemId),
    inArray(dataRoomBoardItemSubmission.status, [...SUPERSEDABLE_SUBS]),
  ];
  if (scope.kind === "viewerLink") {
    filters.push(eq(dataRoomBoardItemSubmission.viewerId, scope.viewerId));
    filters.push(eq(dataRoomBoardItemSubmission.linkId, scope.linkId));
  }
  if (exceptId) {
    filters.push(ne(dataRoomBoardItemSubmission.id, exceptId));
  }
  const superseded = await tx
    .update(dataRoomBoardItemSubmission)
    .set({
      status: "SUPERSEDED",
      ...(winningId ? { supersededBySubmissionId: winningId } : {}),
    })
    .where(andAll(...filters))
    .returning({ id: dataRoomBoardItemSubmission.id });
  return superseded.map((row) => row.id);
}

export async function lockEntry(
  tx: DbOrTx,
  input: { itemId: string; dataRoomId: string; organizationId: string },
): Promise<LockedEntry | null> {
  const locked = await tx
    .select({
      id: dataRoomBoardItem.id,
      requestStatus: dataRoomBoardItem.requestStatus,
      organizationId: dataRoom.organizationId,
    })
    .from(dataRoomBoardItem)
    .innerJoin(dataRoom, eq(dataRoom.id, dataRoomBoardItem.dataRoomId))
    .where(
      and(
        eq(dataRoomBoardItem.id, input.itemId),
        eq(dataRoomBoardItem.dataRoomId, input.dataRoomId),
        isNull(dataRoomBoardItem.archivedAt),
      ),
    )
    .for("update");

  const item = locked[0];
  if (!item || item.organizationId !== input.organizationId) return null;
  return item;
}

export async function countOpenSubs(
  tx: DbOrTx,
  itemId: string,
  exceptId?: string,
): Promise<{ pending: number; rejected: number }> {
  const rows = await tx
    .select({
      id: dataRoomBoardItemSubmission.id,
      status: dataRoomBoardItemSubmission.status,
    })
    .from(dataRoomBoardItemSubmission)
    .where(
      and(
        eq(dataRoomBoardItemSubmission.itemId, itemId),
        inArray(dataRoomBoardItemSubmission.status, [...SUPERSEDABLE_SUBS]),
      ),
    );
  let pending = 0;
  let rejected = 0;
  for (const row of rows) {
    if (exceptId && row.id === exceptId) continue;
    if (row.status === "PENDING_REVIEW") pending += 1;
    else if (row.status === "REJECTED") rejected += 1;
  }
  return { pending, rejected };
}
