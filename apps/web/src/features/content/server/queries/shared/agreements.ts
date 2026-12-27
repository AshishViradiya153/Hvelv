import "server-only";

import {
  asc,
  db,
  desc,
  eq,
  exists,
  fk,
  ilike,
  inArray,
  isNull,
  relatedCount,
  sql,
  type SQL,
} from "@hvelv/db";
import { document, Link } from "@hvelv/db/schema";
import { boundedPage, boundedPageCount } from "@hvelv/shared/api/pagination";
import {
  chunkList,
  clampListPerPage,
  containsLikePattern,
  escapeLikePattern,
  INCLUDE_IDS_CHUNK,
  OPTION_SEARCH_LIMIT,
} from "@hvelv/shared/lib/listParams";

import {
  appendCreatedAtSql,
  type CreatedAtFilterOptions,
} from "@/features/content/server/queries/shared/createdAtFilter";
import {
  type Agreement,
  type AgreementOption,
  type AgreementOptions,
  type Agreements,
} from "@/features/content/shared/misc/agreements.ts";
import { personalOnlySql } from "@/lib/api/documentOwnership";
import { andAll } from "@/lib/db/sqlPredicates";
import { columnSortOrDefault } from "@/lib/parsers/columnSortParam";

type AgreementRow = {
  id: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
  isArchived: boolean;
  type: string | null;
  contentType: string | null;
  agreementLinksCount: number;
  primaryProcessingStatus: string | null;
};

type AgreementOptionRow = Omit<
  AgreementRow,
  "agreementLinksCount" | "primaryProcessingStatus"
>;

function mapAgreementRow(doc: AgreementRow): Agreement {
  return {
    id: doc.id,
    name: doc.name,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
    isArchived: doc.isArchived,
    primaryProcessingStatus: doc.primaryProcessingStatus,
    document: {
      id: doc.id,
      name: doc.name,
      type: doc.type,
      contentType: doc.contentType,
    },
    _count: {
      links: doc.agreementLinksCount,
    },
  };
}

interface AgreementsOptions {
  organizationId: string;
  page?: number | undefined;
  perPage?: number | undefined;
  isArchived?: boolean | undefined;
  name?: string | undefined;
  includeAgreementIds?: string[] | undefined;
  createdAt?: CreatedAtFilterOptions | undefined;
  ownerId?: string | undefined;
  ownOnlyUserId?: string | undefined;
  /** Caller for personal-placement exclusion (non-ALL scopes). */
  callerUserId?: string | undefined;
  callerScope?: "ALL" | "SHARED" | undefined;
  hasLinksOnly?: boolean | undefined;
  sort?: string | undefined;
}

const DEFAULT_AGREEMENT_SORT: { id: string; desc: boolean }[] = [
  { id: "createdAt", desc: true },
];

function buildAgreementOrderBy(t: typeof document, sort?: string): SQL[] {
  const entries = columnSortOrDefault(sort, DEFAULT_AGREEMENT_SORT);
  const parts: SQL[] = [];
  for (const entry of entries) {
    if (entry.id === "name") {
      parts.push(entry.desc ? desc(t.name) : asc(t.name));
    } else {
      parts.push(entry.desc ? desc(t.createdAt) : asc(t.createdAt));
    }
  }
  // Stable pagination needs a unique tiebreak (see roomTasks tiebreak).
  parts.push(asc(t.id));
  return parts;
}

function buildAgreementWhere(
  params: AgreementsOptions,
  t: typeof document,
): SQL {
  const conds: SQL[] = [
    eq(t.organizationId, params.organizationId),
    isNull(t.deletedAt),
    eq(t.status, "active"),
    eq(t.isAgreement, true),
  ];

  const includeIds = params.includeAgreementIds;
  if (includeIds && includeIds.length > 0) {
    conds.push(inArray(t.id, includeIds));
  } else {
    conds.push(eq(t.isArchived, params.isArchived ?? false));
  }

  if (params.name?.trim()) {
    conds.push(ilike(t.name, `%${escapeLikePattern(params.name.trim())}%`));
  }

  appendCreatedAtSql(conds, t.createdAt, params.createdAt);

  const ownerId = params.ownerId?.trim();
  if (ownerId) {
    conds.push(eq(t.ownerId, ownerId));
  }

  if (params.ownOnlyUserId) {
    conds.push(eq(t.ownerId, params.ownOnlyUserId));
  }

  if (
    params.callerUserId &&
    params.callerScope &&
    params.callerScope !== "ALL"
  ) {
    conds.push(
      sql`not (${personalOnlySql(params.organizationId, params.callerUserId, sql`${t.id}`)})`,
    );
  }

  if (params.hasLinksOnly) {
    conds.push(
      exists(
        db
          .select({ one: sql`1` })
          .from(Link)
          .where(eq(Link.agreementDocumentId, t.id)),
      ),
    );
  }

  return andAll(...conds);
}

async function fetchAgreements(options: {
  params: AgreementsOptions;
  offset?: number | undefined;
  limit?: number | undefined;
}): Promise<AgreementRow[]> {
  return db.query.document.findMany({
    columns: {
      id: true,
      name: true,
      createdAt: true,
      updatedAt: true,
      isArchived: true,
      type: true,
      contentType: true,
    },
    where: {
      RAW: (t) => buildAgreementWhere(options.params, t),
    },
    with: {},
    extras: {
      agreementLinksCount: (t) =>
        relatedCount(Link, sql`${fk(Link.agreementDocumentId)} = ${t.id}`),
      primaryProcessingStatus: (t) =>
        sql<
          string | null
        >`(select "processingStatus" from "DocumentVersion" where "documentId" = ${t.id} and "isPrimary" = true limit 1)`,
    },
    orderBy: (t) => buildAgreementOrderBy(t, options.params.sort),
    ...(options.offset !== undefined ? { offset: options.offset } : {}),
    ...(options.limit !== undefined ? { limit: options.limit } : {}),
  });
}

export async function getAgreements(
  params: AgreementsOptions,
): Promise<Agreements> {
  const where = buildAgreementWhere(params, document);

  if (params.includeAgreementIds && params.includeAgreementIds.length > 0) {
    // Chunk the id list: one giant IN-list would blow up the query and its
    // result in a single round trip.
    const chunks: string[][] = [];
    for (
      let i = 0;
      i < params.includeAgreementIds.length;
      i += INCLUDE_IDS_CHUNK
    ) {
      chunks.push(params.includeAgreementIds.slice(i, i + INCLUDE_IDS_CHUNK));
    }
    const batched = await Promise.all(
      chunks.map((ids) =>
        fetchAgreements({
          params: { ...params, includeAgreementIds: ids },
        }),
      ),
    );
    const byId = new Map(batched.flat().map((row) => [row.id, row]));
    const documents = params.includeAgreementIds
      .map((id) => byId.get(id))
      .filter((row): row is AgreementRow => row !== undefined);
    const agreements = documents.map(mapAgreementRow);
    return {
      agreements,
      total: agreements.length,
      pageCount: 1,
      servedPage: 1,
    };
  }

  const perPage = clampListPerPage(params.perPage, {
    defaultPerPage: 10,
    maxPerPage: 100,
  });
  const window = boundedPage(params.page ?? 1, perPage);

  const [total, documents] = await Promise.all([
    db.$count(document, where),
    fetchAgreements({
      params,
      offset: window.offset,
      limit: window.perPage,
    }),
  ]);

  const pageCount = boundedPageCount(
    total === 0 ? 1 : Math.ceil(total / perPage),
    perPage,
  );

  return {
    agreements: documents.map(mapAgreementRow),
    total,
    pageCount,
    servedPage: window.page,
  };
}

function agreementOption(doc: AgreementOptionRow): AgreementOption {
  return {
    id: doc.id,
    name: doc.name,
    // The wire carries dates as strings; the picker keeps them as strings.
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
    isArchived: doc.isArchived,
    type: doc.type,
    contentType: doc.contentType,
  };
}

const agreementOptionColumns = {
  id: true,
  name: true,
  createdAt: true,
  updatedAt: true,
  isArchived: true,
  type: true,
  contentType: true,
} as const;

function agreementOptionConds(
  organizationId: string,
  t: typeof document,
): SQL[] {
  return [
    eq(t.organizationId, organizationId),
    isNull(t.deletedAt),
    eq(t.status, "active"),
    eq(t.isAgreement, true),
  ];
}

function findAgreementOptions(
  organizationId: string,
  extra: (t: typeof document) => SQL[],
  limit?: number,
): Promise<AgreementOptionRow[]> {
  return db.query.document.findMany({
    columns: agreementOptionColumns,
    where: {
      RAW: (t) =>
        andAll(...agreementOptionConds(organizationId, t), ...extra(t)),
    },
    orderBy: (t) => buildAgreementOrderBy(t),
    ...(limit !== undefined ? { limit } : {}),
  });
}

/** Agreement picker: active matches plus current includeIds, even if archived. */
export async function getAgreementOptions(params: {
  organizationId: string;
  search?: string | undefined;
  includeIds?: string[] | undefined;
  ownOnlyUserId?: string | undefined;
  callerUserId?: string | undefined;
  callerScope?: "ALL" | "SHARED" | undefined;
}): Promise<AgreementOptions> {
  const search = containsLikePattern(params.search);
  const includeIds = [
    ...new Set((params.includeIds ?? []).filter((id) => id.length > 0)),
  ];

  const scopeConds = (t: typeof document): SQL[] => [
    ...(params.ownOnlyUserId ? [eq(t.ownerId, params.ownOnlyUserId)] : []),
    ...(params.callerUserId &&
    params.callerScope &&
    params.callerScope !== "ALL"
      ? [
          sql`not (${personalOnlySql(params.organizationId, params.callerUserId, sql`${t.id}`)})`,
        ]
      : []),
  ];

  const [matches, included] = await Promise.all([
    findAgreementOptions(
      params.organizationId,
      (t) => [
        eq(t.isArchived, false),
        ...(search ? [ilike(t.name, search)] : []),
        ...scopeConds(t),
      ],
      OPTION_SEARCH_LIMIT,
    ),
    includeIds.length
      ? Promise.all(
          chunkList(includeIds, INCLUDE_IDS_CHUNK).map((ids) =>
            findAgreementOptions(params.organizationId, (t) => [
              inArray(t.id, ids),
              ...scopeConds(t),
            ]),
          ),
        ).then((chunks) => chunks.flat())
      : Promise.resolve<AgreementOptionRow[]>([]),
  ]);

  const byId = new Map<string, AgreementOptionRow>();
  for (const row of matches) byId.set(row.id, row);
  for (const row of included) byId.set(row.id, row);

  return { agreements: [...byId.values()].map(agreementOption) };
}
