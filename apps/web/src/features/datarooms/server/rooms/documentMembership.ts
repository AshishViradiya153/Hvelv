import "server-only";

import { db } from "@hvelv/db";

import { ApiError } from "@/lib/api/errors";

export async function isDocumentActiveInRoom({
  documentId,
  dataRoomId,
}: {
  documentId: string;
  dataRoomId: string;
}): Promise<boolean> {
  const placement = await db.query.node.findFirst({
    columns: { id: true },
    where: {
      documentId,
      dataRoomId,
      spaceType: "DATAROOM",
      nodeType: "DOCUMENT",
      status: "active",
    },
  });
  return Boolean(placement);
}

export async function assertDocumentActiveInRoom(params: {
  documentId: string;
  dataRoomId: string;
}): Promise<void> {
  if (!(await isDocumentActiveInRoom(params))) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
}
