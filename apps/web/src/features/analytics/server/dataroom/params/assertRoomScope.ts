import "server-only";

import { db } from "@hvelv/db";

import { ApiError } from "@/lib/api/errors";
import { LINK_TYPE } from "@/lib/constants/linkTypes";

export async function hasRoomScope(params: {
  dataroomId: string;
  organizationId: string;
  groupId?: string | undefined;
  linkId?: string | undefined;
}): Promise<boolean> {
  const { dataroomId, organizationId, groupId, linkId } = params;

  const [group, link] = await Promise.all([
    groupId
      ? db.query.ViewerGroup.findFirst({
          where: { id: groupId, dataRoomId: dataroomId, organizationId },
          columns: { id: true },
        })
      : null,
    linkId
      ? db.query.Link.findFirst({
          where: {
            id: linkId,
            dataRoomId: dataroomId,
            organizationId,
            linkType: {
              in: [LINK_TYPE.DATAROOM_LINK, LINK_TYPE.FILE_REQUEST_LINK],
            },
          },
          columns: { id: true },
        })
      : null,
  ]);

  if (groupId && !group) return false;
  if (linkId && !link) return false;

  // No group/link filter: the room must still belong to the org.
  if (!groupId && !linkId) {
    const room = await db.query.dataRoom.findFirst({
      where: { id: dataroomId, organizationId },
      columns: { id: true },
    });
    if (!room) return false;
  }

  return true;
}

export async function assertRoomScope(params: {
  dataroomId: string;
  organizationId: string;
  groupId?: string | undefined;
  linkId?: string | undefined;
}): Promise<void> {
  if (!(await hasRoomScope(params))) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
}
