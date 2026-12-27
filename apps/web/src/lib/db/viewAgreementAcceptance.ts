import "server-only";

import {
  aliasedTable,
  db,
  desc,
  eq,
  exists,
  inArray,
  isNotNull,
  isNull,
  sql,
  type SQL,
} from "@hvelv/db";
import {
  AgreementResponse,
  document,
  DocumentVersion,
  Link,
  View,
} from "@hvelv/db/schema";

import { andAll, orAll } from "@/lib/db/sqlPredicates";

export type ViewAgreementAcceptance = {
  isAgreementAccepted: true;
  agreementAcceptanceId: string;
  agreementAcceptedAt: Date;
  agreementDocumentId: string;
  agreementDocumentVersionId: string;
};

type AcceptanceRow = {
  viewId: string;
  directAcceptanceId: string | null;
  directAcceptedAt: Date | null;
  directDocumentId: string | null;
  directDocumentVersionId: string | null;
  rootAcceptanceId: string | null;
  rootAcceptedAt: Date | null;
  rootDocumentId: string | null;
  rootDocumentVersionId: string | null;
};

type AcceptanceTables = {
  view: typeof View;
  rootView: typeof View;
  link: typeof Link;
  agreementDocument: typeof document;
  agreementVersion: typeof DocumentVersion;
  response: typeof AgreementResponse;
};

function rootAcceptanceConditions({
  view,
  rootView,
  link,
  agreementDocument,
  agreementVersion,
  response,
}: AcceptanceTables): SQL[] {
  return [
    eq(rootView.id, view.dataRoomViewId),
    eq(rootView.organizationId, view.organizationId),
    eq(rootView.linkId, view.linkId),
    eq(rootView.dataRoomId, view.dataRoomId),
    eq(link.id, view.linkId),
    eq(link.organizationId, view.organizationId),
    eq(agreementDocument.id, link.agreementDocumentId),
    eq(agreementDocument.organizationId, view.organizationId),
    eq(response.viewId, rootView.id),
    eq(response.documentId, link.agreementDocumentId),
    eq(agreementVersion.id, response.documentVersionId),
    eq(agreementVersion.documentId, response.documentId),
  ];
}

export function agreementAcceptedCond(view: typeof View): SQL {
  const response = aliasedTable(AgreementResponse, "agreementResponse");
  const rootView = aliasedTable(View, "agreementRootView");
  const link = aliasedTable(Link, "agreementLink");
  const agreementDocument = aliasedTable(document, "agreementDocument");
  const agreementVersion = aliasedTable(DocumentVersion, "agreementVersion");
  const directDocument = aliasedTable(document, "condDirectDocument");
  const directVersion = aliasedTable(DocumentVersion, "condDirectVersion");

  return orAll(
    exists(
      db
        .select({ one: sql`1` })
        .from(response)
        .leftJoin(link, eq(link.id, view.linkId))
        // Same direct-acceptance predicate as the fetcher below: response +
        // org-scoped document + matching version must all exist.
        .innerJoin(
          directDocument,
          andAll(
            eq(directDocument.id, response.documentId),
            eq(directDocument.organizationId, view.organizationId),
          ),
        )
        .innerJoin(
          directVersion,
          andAll(
            eq(directVersion.id, response.documentVersionId),
            eq(directVersion.documentId, response.documentId),
          ),
        )
        .where(
          andAll(
            eq(response.viewId, view.id),
            orAll(
              isNull(link.id),
              isNull(link.agreementDocumentId),
              eq(response.documentId, link.agreementDocumentId),
            ),
          ),
        ),
    ),
    exists(
      db
        .select({ one: sql`1` })
        .from(response)
        .innerJoin(rootView, eq(rootView.id, response.viewId))
        .innerJoin(link, eq(link.id, view.linkId))
        .innerJoin(
          agreementDocument,
          eq(agreementDocument.id, link.agreementDocumentId),
        )
        .innerJoin(
          agreementVersion,
          andAll(
            eq(agreementVersion.id, response.documentVersionId),
            eq(agreementVersion.documentId, response.documentId),
          ),
        )
        .where(
          andAll(
            ...rootAcceptanceConditions({
              view,
              rootView,
              link,
              agreementDocument,
              agreementVersion,
              response,
            }),
          ),
        ),
    ),
  );
}

export async function getViewAgreementAcceptances(
  viewIds: readonly string[],
  organizationId: string,
): Promise<Map<string, ViewAgreementAcceptance>> {
  const ids = [...new Set(viewIds)];
  if (ids.length === 0) return new Map<string, ViewAgreementAcceptance>();

  const rootView = aliasedTable(View, "agreementRootView");
  const link = aliasedTable(Link, "agreementLink");
  const agreementDocument = aliasedTable(document, "agreementDocument");
  const agreementVersion = aliasedTable(DocumentVersion, "agreementVersion");
  const rootResponse = aliasedTable(AgreementResponse, "rootAgreementResponse");
  const directResponse = aliasedTable(
    AgreementResponse,
    "directAgreementResponse",
  );
  const directDocument = aliasedTable(document, "directAgreementDocument");
  const directVersion = aliasedTable(DocumentVersion, "directAgreementVersion");
  const acceptedAt = sql<Date>`coalesce(${directResponse.acceptedAt}, ${rootResponse.acceptedAt})`;
  const acceptanceId = sql<string>`coalesce(${directResponse.id}, ${rootResponse.id})`;

  const rows: AcceptanceRow[] = await db
    .selectDistinctOn([View.id], {
      viewId: View.id,
      directAcceptanceId: directResponse.id,
      directAcceptedAt: directResponse.acceptedAt,
      directDocumentId: directResponse.documentId,
      directDocumentVersionId: directResponse.documentVersionId,
      rootAcceptanceId: rootResponse.id,
      rootAcceptedAt: rootResponse.acceptedAt,
      rootDocumentId: rootResponse.documentId,
      rootDocumentVersionId: rootResponse.documentVersionId,
    })
    .from(View)
    .leftJoin(
      rootView,
      andAll(
        eq(rootView.id, View.dataRoomViewId),
        eq(rootView.organizationId, View.organizationId),
        eq(rootView.linkId, View.linkId),
        eq(rootView.dataRoomId, View.dataRoomId),
      ),
    )
    .leftJoin(
      link,
      andAll(
        eq(link.id, View.linkId),
        eq(link.organizationId, View.organizationId),
      ),
    )
    .leftJoin(
      agreementDocument,
      andAll(
        eq(agreementDocument.id, link.agreementDocumentId),
        eq(agreementDocument.organizationId, View.organizationId),
      ),
    )
    .leftJoin(
      rootResponse,
      andAll(
        eq(rootResponse.viewId, rootView.id),
        eq(rootResponse.documentId, link.agreementDocumentId),
        eq(rootResponse.documentId, agreementDocument.id),
      ),
    )
    .leftJoin(
      agreementVersion,
      andAll(
        eq(agreementVersion.id, rootResponse.documentVersionId),
        eq(agreementVersion.documentId, rootResponse.documentId),
      ),
    )
    .leftJoin(
      directResponse,
      andAll(
        eq(directResponse.viewId, View.id),
        orAll(
          isNull(link.agreementDocumentId),
          eq(directResponse.documentId, link.agreementDocumentId),
        ),
      ),
    )
    .leftJoin(
      directDocument,
      andAll(
        eq(directDocument.id, directResponse.documentId),
        eq(directDocument.organizationId, View.organizationId),
      ),
    )
    .leftJoin(
      directVersion,
      andAll(
        eq(directVersion.id, directResponse.documentVersionId),
        eq(directVersion.documentId, directResponse.documentId),
      ),
    )
    .where(
      andAll(
        inArray(View.id, ids),
        eq(View.organizationId, organizationId),
        orAll(
          andAll(
            isNotNull(directResponse.id),
            isNotNull(directDocument.id),
            isNotNull(directVersion.id),
          ),
          andAll(isNotNull(rootResponse.id), isNotNull(agreementVersion.id)),
        ),
      ),
    )
    .orderBy(
      View.id,
      desc(sql`case when ${directResponse.id} is not null then 0 else 1 end`),
      desc(acceptedAt),
      desc(acceptanceId),
    );

  const entries: Array<[string, ViewAgreementAcceptance]> = [];
  for (const row of rows) {
    // Per-field coalesce (mirrors the SQL ORDER BY coalesce): a direct row
    // with a null acceptedAt but a valid root timestamp still counts.
    const agreementAcceptanceId =
      row.directAcceptanceId ?? row.rootAcceptanceId;
    const agreementAcceptedAt = row.directAcceptedAt ?? row.rootAcceptedAt;
    const agreementDocumentId = row.directDocumentId ?? row.rootDocumentId;
    const agreementDocumentVersionId =
      row.directDocumentVersionId ?? row.rootDocumentVersionId;
    if (
      !agreementAcceptanceId ||
      !agreementAcceptedAt ||
      !agreementDocumentId ||
      !agreementDocumentVersionId
    ) {
      // Skip one malformed row instead of failing the whole batch.
      console.warn("[viewAgreementAcceptance] incomplete acceptance row", {
        viewId: row.viewId,
      });
      continue;
    }
    entries.push([
      row.viewId,
      {
        isAgreementAccepted: true,
        agreementAcceptanceId,
        agreementAcceptedAt,
        agreementDocumentId,
        agreementDocumentVersionId,
      },
    ]);
  }
  return new Map(entries);
}
