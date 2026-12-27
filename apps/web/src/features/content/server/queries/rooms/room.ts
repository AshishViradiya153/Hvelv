import "server-only";

import { cache } from "react";

import { and, db, eq, notExists } from "@hvelv/db";
import { dataRoom, dataRoomExcludedMember } from "@hvelv/db/schema";

import { andAll } from "@/lib/db/sqlPredicates";

export type RoomRecord = typeof dataRoom.$inferSelect;

const _getRoom = async (
  dataroomId: string,
  organizationId: string,
  userId?: string,
): Promise<RoomRecord | null> => {
  const dataroom = await db.query.dataRoom.findFirst({
    where: {
      RAW: (t) => {
        const conds = [
          eq(t.id, dataroomId),
          eq(t.organizationId, organizationId),
        ];

        if (userId) {
          conds.push(
            notExists(
              db
                .select({ one: dataRoomExcludedMember.userId })
                .from(dataRoomExcludedMember)
                .where(
                  and(
                    eq(dataRoomExcludedMember.dataRoomId, t.id),
                    eq(dataRoomExcludedMember.userId, userId),
                  ),
                ),
            ),
          );
        }

        return andAll(...conds);
      },
    },
  });

  return dataroom ?? null;
};

export const getRoom = cache(_getRoom);
