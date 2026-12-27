import "server-only";

import { db, eq, isNull, ne, type DbOrTx } from "@hvelv/db";

import { sectionOnLink } from "@/features/datarooms/schemas/requests";
import { andAll } from "@/lib/db/sqlPredicates";

import { linkSectionIds } from "./linkSections";

type Fail = { ok: false; code: string; message: string };

export type BoardItem = NonNullable<Awaited<ReturnType<typeof fetchItem>>>;

export async function loadLinkBoardItem(input: {
  boardItemId: string;
  dataRoomId: string;
  linkId: string;
  tx?: DbOrTx | undefined;
}): Promise<{ ok: true; item: BoardItem } | Fail> {
  const tx = input.tx ?? db;

  const attached = await linkSectionIds(input.linkId, tx);
  if (attached.length === 0) {
    return {
      ok: false,
      code: "request_not_on_link",
      message: "This link has no task sections.",
    };
  }

  const item = await fetchItem(tx, input.boardItemId, input.dataRoomId);

  if (!item) {
    return {
      ok: false,
      code: "request_not_found",
      message: "Task not found.",
    };
  }

  if (!sectionOnLink(item.sectionId, attached)) {
    return {
      ok: false,
      code: "request_not_on_link",
      message: "This task is not available on this link.",
    };
  }

  return { ok: true, item };
}

async function fetchItem(tx: DbOrTx, boardItemId: string, dataRoomId: string) {
  return tx.query.dataRoomBoardItem.findFirst({
    columns: {
      id: true,
      dataRoomId: true,
      sectionId: true,
      requestStatus: true,
      dueAt: true,
      title: true,
      parentItemId: true,
      archivedAt: true,
      status: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, boardItemId),
          eq(t.dataRoomId, dataRoomId),
          isNull(t.parentItemId),
          isNull(t.archivedAt),
          ne(t.status, "CANCELLED"),
        ),
    },
    with: {
      dataRoomBoardItemActions: {
        columns: {
          type: true,
          linkName: true,
          linkUrl: true,
          documentId: true,
          uploadNodeId: true,
        },
        limit: 1,
        with: {
          document: {
            columns: {
              id: true,
              name: true,
              organizationId: true,
              status: true,
              deletedAt: true,
              downloadOnly: true,
            },
            with: {
              DocumentVersions: {
                columns: {
                  type: true,
                  originalFilePath: true,
                  transcodedFilePath: true,
                  storageType: true,
                  originalFileName: true,
                  bucket: true,
                  region: true,
                  provider: true,
                  endpoint: true,
                  credentialId: true,
                  keyPrefix: true,
                  forcePathStyle: true,
                },
                // The primary version, like every other delivery path: a task
                // download must hand out the same file the room shows.
                where: { isPrimary: true },
                limit: 1,
              },
            },
          },
        },
      },
    },
  });
}
