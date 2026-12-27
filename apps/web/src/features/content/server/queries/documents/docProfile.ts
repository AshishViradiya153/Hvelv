import "server-only";

import { and, db, eq, exists, isNull, sql } from "@hvelv/db";
import { node } from "@hvelv/db/schema";

import type { LinkContext } from "@/lib/actions/linkData";
import { andAll } from "@/lib/db/sqlPredicates";

export type DocProfile = NonNullable<
  NonNullable<LinkContext["link"]>["document"]
>;

export async function getDocProfile(
  documentId: string,
  dataRoomId: string,
): Promise<DocProfile | null> {
  const doc = await db.query.document.findFirst({
    columns: {
      isAgreement: true,
      type: true,
      contentType: true,
      downloadOnly: true,
      fileSize: true,
      viewOrientation: true,
      externalUri: true,
      name: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, documentId),
          isNull(t.deletedAt),
          eq(t.status, "active"),
          exists(
            db
              .select({ one: sql`1` })
              .from(node)
              .where(
                and(
                  eq(node.documentId, t.id),
                  eq(node.dataRoomId, dataRoomId),
                  eq(node.spaceType, "DATAROOM"),
                  eq(node.nodeType, "DOCUMENT"),
                  eq(node.status, "active"),
                ),
              ),
          ),
        ),
    },
    with: {
      DocumentVersions: {
        columns: {
          type: true,
          contentType: true,
        },
        orderBy: { isPrimary: "desc", versionNumber: "desc" },
        limit: 1,
      },
    },
  });

  if (!doc) return null;

  const version = doc.DocumentVersions[0];

  return {
    isAgreement: doc.isAgreement,
    type: version?.type ?? doc.type,
    contentType: version?.contentType ?? doc.contentType,
    downloadOnly: doc.downloadOnly,
    fileSize: doc.fileSize,
    viewOrientation: doc.viewOrientation,
    externalUri: doc.externalUri,
    name: doc.name,
  };
}
