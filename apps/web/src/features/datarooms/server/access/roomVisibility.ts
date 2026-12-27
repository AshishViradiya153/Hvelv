import "server-only";

import { sql, type SQL, type SQLWrapper } from "@hvelv/db";

export type RoomVisibilityPredicateInput = {
  /** Column or bound value holding the member's role ('owner' | 'admin' | 'member'). */
  role: SQLWrapper;
  /** Correlated `exists(...)` on dataRoomExcludedMember for this room and user. */
  excluded: SQL;
};

/** Owners/admins bypass exclusion; members see non-excluded rooms. */
export function roomVisibilityPredicate({
  role,
  excluded,
}: RoomVisibilityPredicateInput): SQL<boolean> {
  return sql<boolean>`
    case
      when ${role} is null then false
      when ${role} in ('owner', 'admin') then true
      else not (${excluded})
    end
  `;
}
