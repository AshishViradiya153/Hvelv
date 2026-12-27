import "server-only";

import { eq, inArray, isNull, type SQL } from "@hvelv/db";
import { View } from "@hvelv/db/schema";

import { andAll } from "@/lib/db/sqlPredicates";

type ViewCols = Pick<typeof View, "viewType" | "documentId">;

type VerificationCols = {
  verified?: boolean | null | undefined;
};

/** Verification is a property of this visit, never inferred from a later contact proof. */
export function isVerifiedVisit(
  view: VerificationCols | null | undefined,
): boolean {
  return view?.verified === true;
}

/** A room session is the landing view, not the documents opened from it; those are their own visits. */
export function roomSessionSql(t: ViewCols): SQL {
  return andAll(
    isNull(t.documentId),
    inArray(t.viewType, ["DATAROOM_VIEW", "FILE_REQUEST_VIEW"]),
  );
}

/** Verified only when this visit itself carries a verification grant. */
export function verifiedViewCondition(t: typeof View): SQL {
  return eq(t.verified, true);
}
