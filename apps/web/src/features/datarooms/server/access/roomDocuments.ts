import "server-only";

import { db } from "@hvelv/db";

/** The org filter stops a room reading another org's doc; ids arrive via placements, not a trusted lookup. */
export async function roomDocumentsById(args: {
  organizationId: string;
  documentIds: string[];
}) {
  return db.query.document.findMany({
    columns: { id: true, name: true, isAgreement: true, isArchived: true },
    where: {
      id: { in: args.documentIds },
      organizationId: args.organizationId,
    },
  });
}
