import "server-only";

import {
  aliasedTable,
  and,
  db,
  eq,
  exists,
  inArray,
  isNull,
  notInArray,
  sql,
} from "@hvelv/db";
import { AgreementResponse, View } from "@hvelv/db/schema";
import { boundedPage, boundedPageCount } from "@hvelv/shared/api/pagination";
import { clampListPerPage } from "@hvelv/shared/lib/listParams";

import type {
  AgreementAcceptance,
  AgreementAcceptances,
} from "@/features/agreements/shared/acceptances";
import {
  decodeCursor,
  encodeCursor,
  keysetCondition,
} from "@/lib/api/cursorPage";
import { buildCursorScope } from "@/lib/api/scopedCursor";
import { andAll, orAll } from "@/lib/db/sqlPredicates";

export interface AgreementAcceptancesQuery {
  documentId: string;
  organizationId: string;
  /** Content document whose views collected acceptances (any attached
   * agreement). Wins over `documentId` when set. */
  viewDocumentId?: string | undefined;
  page?: number | undefined;
  perPage?: number | undefined;
  /** Keyset mode when a signed, scope-bound cursor is present (walk via nextCursor);
   * undefined keeps the dashboard's bounded offset mode. Offset paging is capped
   * at PAGE_MAX_OFFSET (10k rows) by `boundedPage`; use `cursor` beyond that. */
  cursor?: string | undefined;
  /** Rooms the reader is excluded from: acceptances collected there are hidden. */
  excludedDataRoomIds: string[];
  /** When set, only acceptances from these rooms are visible (narrowed keys,
   * OWN_ONLY actors). Empty array hides all room views. */
  dataRoomAllowlist?: readonly string[] | undefined;
  /** Also include acceptances collected via document links (null-room
   * views) when the actor was authorized on the document itself. */
  includeNullRoomViews?: boolean | undefined;
}

export const getAgreementAcceptances = async (
  params: AgreementAcceptancesQuery,
): Promise<AgreementAcceptances> => {
  const { documentId, organizationId, page = 1 } = params;
  const perPage = clampListPerPage(params.perPage, {
    defaultPerPage: 10,
    maxPerPage: 100,
  });
  const window = boundedPage(page, perPage);

  const viewScope = andAll(
    eq(View.organizationId, organizationId),
    ...(params.excludedDataRoomIds.length > 0
      ? [
          orAll(
            isNull(View.dataRoomId),
            notInArray(View.dataRoomId, params.excludedDataRoomIds),
          ),
        ]
      : []),
    ...(params.dataRoomAllowlist !== undefined
      ? [
          params.dataRoomAllowlist.length > 0
            ? orAll(
                ...(params.includeNullRoomViews
                  ? [isNull(View.dataRoomId)]
                  : []),
                inArray(View.dataRoomId, [...params.dataRoomAllowlist]),
              )
            : params.includeNullRoomViews
              ? isNull(View.dataRoomId)
              : sql`false`,
        ]
      : []),
  );

  const childView = aliasedTable(View, "childView");
  const responseScope = (t: typeof AgreementResponse) =>
    // Acceptances are stored against the agreement document; a content
    // document's activity instead matches the views taken on it — including
    // room-root acceptances (the root view is a child view's session root).
    params.viewDocumentId
      ? andAll(
          exists(
            db
              .select({ one: sql`1` })
              .from(View)
              .where(
                and(
                  eq(View.id, t.viewId),
                  orAll(
                    eq(View.documentId, params.viewDocumentId),
                    andAll(
                      isNull(View.documentId),
                      exists(
                        db
                          .select({ one: sql`1` })
                          .from(childView)
                          .where(
                            and(
                              eq(childView.dataRoomViewId, View.id),
                              eq(childView.documentId, params.viewDocumentId),
                              eq(childView.organizationId, organizationId),
                            ),
                          ),
                      ),
                    ),
                  ),
                  viewScope,
                ),
              ),
          ),
        )
      : andAll(
          eq(t.documentId, documentId),
          exists(
            db
              .select({ one: sql`1` })
              .from(View)
              .where(and(eq(View.id, t.viewId), viewScope)),
          ),
        );

  const cursorMode = params.cursor !== undefined;
  const sortKey = cursorMode
    ? buildCursorScope("agreement-acceptances:v1", {
        organizationId,
        documentId,
        viewDocumentId: params.viewDocumentId ?? null,
        excluded: [...params.excludedDataRoomIds].toSorted(),
        allowlist: params.dataRoomAllowlist
          ? [...params.dataRoomAllowlist].toSorted()
          : undefined,
        includeNullRoomViews: params.includeNullRoomViews ?? false,
      })
    : null;
  const cursor =
    cursorMode && sortKey
      ? decodeCursor(sortKey, params.cursor, "date")
      : undefined;

  const [acceptances, total] = await Promise.all([
    db.query.AgreementResponse.findMany({
      where: {
        RAW: (t) =>
          andAll(
            responseScope(t),
            ...(cursor
              ? [keysetCondition(t.acceptedAt, t.id, cursor, "desc")]
              : []),
          ),
      },
      columns: {
        id: true,
        documentId: true,
        documentVersionId: true,
        acceptedAt: true,
        viewerName: true,
        viewerEmail: true,
      },
      with: {
        document: {
          columns: {
            name: true,
          },
        },
        DocumentVersion: {
          columns: {
            versionNumber: true,
          },
        },
        View: {
          columns: {
            id: true,
            linkId: true,
            dataRoomId: true,
          },
          with: {
            Link: {
              columns: {
                name: true,
              },
            },
            dataRoom: {
              columns: {
                name: true,
              },
            },
          },
        },
      },
      orderBy: (t, { desc }) => [desc(t.acceptedAt), desc(t.id)],
      ...(cursorMode
        ? { limit: perPage + 1 }
        : { offset: window.offset, limit: perPage }),
    }),
    db.$count(AgreementResponse, responseScope(AgreementResponse)),
  ]);

  const hasMore = cursorMode && acceptances.length > perPage;
  const pageRows = cursorMode ? acceptances.slice(0, perPage) : acceptances;
  const lastRow = pageRows[pageRows.length - 1];
  const nextCursor =
    cursorMode && sortKey && hasMore && lastRow
      ? encodeCursor(sortKey, { at: lastRow.acceptedAt, id: lastRow.id })
      : null;

  const formattedAcceptances: AgreementAcceptance[] = pageRows.map(
    (acceptance) => ({
      id: acceptance.id,
      viewerName: acceptance.viewerName,
      viewerEmail: acceptance.viewerEmail,
      acceptedAt: acceptance.acceptedAt.toISOString(),
      linkId: acceptance.View.linkId,
      linkName: acceptance.View.Link?.name || null,
      viewId: acceptance.View.id,
      dataRoomId: acceptance.View.dataRoomId,
      dataRoomName: acceptance.View.dataRoom?.name || null,
      agreementDocumentId: acceptance.documentId,
      agreementDocumentName: acceptance.document.name || null,
      documentVersionId: acceptance.documentVersionId,
      versionNumber: acceptance.DocumentVersion.versionNumber,
    }),
  );

  const pageCount = boundedPageCount(Math.ceil(total / perPage), perPage);

  return {
    acceptances: formattedAcceptances,
    total,
    pageCount,
    servedPage: cursorMode ? 1 : window.page,
    ...(cursorMode ? { nextCursor } : {}),
  };
};
