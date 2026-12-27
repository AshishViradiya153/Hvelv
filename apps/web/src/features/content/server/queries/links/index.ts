import "server-only";

import { cache } from "react";

import {
  and,
  asc,
  count,
  db,
  desc,
  eq,
  exists,
  ilike,
  inArray,
  isNull,
  notInArray,
  sql,
  type SQL,
} from "@hvelv/db";
import {
  dataRoom,
  document,
  Domain,
  LinkInvitationCampaign,
  Link as LinkTable,
  LinkTag,
  node,
  Tag,
  ViewerGroup,
} from "@hvelv/db/schema";
import { boundedPage, boundedPageCount } from "@hvelv/shared/api/pagination";
import { escapeLikePattern } from "@hvelv/shared/lib/listParams";

import {
  linkAccessListFiltersActive,
  linkAccessListWhere,
} from "@/features/content/server/filters/linkAccessFilters";
import { applyLinkAdvancedFilters } from "@/features/content/server/filters/linkAdvancedFilters";
import type { Link, Links } from "@/features/content/server/links";
import {
  applyLinkAudienceFilter,
  applyLinkDownloadFilter,
  applyLinkExpiresFilter,
  applyLinkStatusFilter,
} from "@/features/content/server/queries/links/linkFacetFilters";
import {
  applyLinkCreatedAt,
  applyLinkExpiresAt,
} from "@/features/content/server/queries/shared/createdAtFilter";
import type { CreatedAtFilterOptions as DateTimeRangeFilterParams } from "@/features/content/shared/tables/params/tableParams.ts";
import { keysetCondition, type CursorPosition } from "@/lib/api/cursorPage";
import {
  LINK_DEFAULT_DOMAIN_VALUE,
  type LinkAdvancedFilters,
  type LinkDownloadFilter,
  type LinkExpiresFilter,
  type LinkRoomAudienceFilter,
  type LinkStatusFilter,
} from "@/lib/constants/linkFilters";
import type { LinkTypeName } from "@/lib/constants/linkTypes";
import { andAll, orAll } from "@/lib/db/sqlPredicates";
import { singleflight } from "@/lib/utils/async/singleflight";
import { isUuid } from "@/lib/utils/isUuid";

const LINK_LIST_FIELD_MAP: Record<string, keyof typeof LinkTable.$inferSelect> =
  {
    name: "name",
    createdAt: "createdAt",
    expiresAt: "expiresAt",
    updatedAt: "updatedAt",
  };

export interface LinksOptions {
  documentId?: string | undefined;
  dataRoomId?: string | undefined;
  /** Actor allowlist pushdown: room-scoped keys only see these rooms.
   * Safe-by-construction even for documentId/groupId-only queries. */
  dataRoomIds?: string[] | undefined;
  /** Rooms the actor may not see; room-less links stay visible. */
  excludeDataRoomIds?: string[] | undefined;
  ownOnlyUserId?: string | undefined;
  groupId?: string | undefined;
  organizationId: string;
  viewerUserId?: string | undefined;
  page?: number | undefined;
  perPage?: number | undefined;
  /** Count-only fast path for list totals (skips row hydration). */
  countOnly?: boolean | undefined;
  sort?: Array<{ id: string; desc: boolean }> | undefined;
  name?: string | undefined;
  linkType?: LinkTypeName[] | undefined;
  tagIds?: string[] | undefined;
  isArchived?: boolean | undefined;
  createdAt?: DateTimeRangeFilterParams | undefined;
  /** Inclusive/exclusive bounds on `LinkTable.expiresAt` (links without expiry are excluded). */
  expiresAtRange?: DateTimeRangeFilterParams | undefined;
  linkStatus?: LinkStatusFilter[] | undefined;
  linkExpiration?: LinkExpiresFilter[] | undefined;
  allowDownloadFilter?: LinkDownloadFilter[] | undefined;
  dataroomAudience?: LinkRoomAudienceFilter[] | undefined;
  advancedFilters?: LinkAdvancedFilters | undefined;
  allowListQuery?: string | undefined;
  blockListQuery?: string | undefined;
  domain?: string[] | undefined;
  take?: number | undefined;
  after?: CursorPosition | undefined;
  /** Backward-window position: return the page immediately preceding it. */
  before?: CursorPosition | undefined;
  /** Creation-order direction for the keyset window; default desc. */
  order?: "asc" | "desc" | undefined;
}

type LinkRow = {
  id: string;
  name: string | null;
  description: string | null;
  key: string | null;
  domainId: string | null;
  Domain: { slug: string } | null;
  linkType: string;
  expiresAt: Date | null;
  emailProtected: boolean;
  emailAuthenticated: boolean;
  allowDownload: boolean | null;
  hasPassword: boolean;
  enableScreenshotProtection: boolean | null;
  enableScreenFencing: boolean | null;
  enableWatermark: boolean | null;
  enableAgreement: boolean | null;
  enableEmbed: boolean;
  allowList?: string[] | undefined;
  denyList?: string[] | undefined;
  isActive: boolean;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
  documentId: string | null;
  dataRoomId: string | null;
  groupId: string | null;
  audienceType: string;
  ViewerGroup: { id: string; name: string } | null;
  LinkTags: Array<{
    Tag: { id: string; name: string; color: string | null };
  }>;
  viewsCount: number;
  invitationCampaignsCount: number;
};

function buildLinkWhere(params: LinksOptions): SQL {
  const conds: SQL[] = [
    eq(LinkTable.organizationId, params.organizationId),
    eq(LinkTable.isArchived, params.isArchived ?? false),
    ...linkAccessListWhere(LinkTable, params),
  ];

  const viewerUserId = params.viewerUserId;
  if (viewerUserId) {
    const personalOwnedPlacement = () =>
      db
        .select({ one: sql`1` })
        .from(node)
        .where(
          and(
            eq(node.documentId, LinkTable.documentId),
            eq(node.spaceType, "PERSONAL"),
            eq(node.ownerId, viewerUserId),
            eq(node.nodeType, "DOCUMENT"),
            eq(node.status, "active"),
          ),
        );
    const sharedPlacement = () => {
      const placement = [
        eq(node.documentId, LinkTable.documentId),
        inArray(node.spaceType, ["LIBRARY", "DATAROOM"]),
        eq(node.nodeType, "DOCUMENT"),
        eq(node.status, "active"),
      ];
      if (params.excludeDataRoomIds?.length) {
        placement.push(
          orAll(
            isNull(node.dataRoomId),
            notInArray(node.dataRoomId, params.excludeDataRoomIds),
          ),
        );
      }
      if (params.dataRoomIds?.length) {
        placement.push(
          orAll(
            isNull(node.dataRoomId),
            inArray(node.dataRoomId, params.dataRoomIds),
          ),
        );
      }
      return db
        .select({ one: sql`1` })
        .from(node)
        .where(and(...placement));
    };
    conds.push(
      orAll(
        isNull(LinkTable.documentId),
        exists(personalOwnedPlacement()),
        exists(sharedPlacement()),
      ),
    );
  }

  if (params.documentId) {
    conds.push(eq(LinkTable.documentId, params.documentId));
  }

  if (params.dataRoomId) {
    conds.push(eq(LinkTable.dataRoomId, params.dataRoomId));
    conds.push(eq(LinkTable.linkType, "DATAROOM_LINK"));
  } else if (params.dataRoomIds && params.dataRoomIds.length > 0) {
    conds.push(inArray(LinkTable.dataRoomId, params.dataRoomIds));
  }
  if (params.excludeDataRoomIds && params.excludeDataRoomIds.length > 0) {
    conds.push(
      orAll(
        isNull(LinkTable.dataRoomId),
        notInArray(LinkTable.dataRoomId, params.excludeDataRoomIds),
      ),
    );
  }

  if (params.ownOnlyUserId) {
    const ownUserId = params.ownOnlyUserId;
    conds.push(
      orAll(
        exists(
          db
            .select({ one: sql`1` })
            .from(document)
            .where(
              and(
                eq(document.id, LinkTable.documentId),
                eq(document.ownerId, ownUserId),
              ),
            ),
        ),
        exists(
          db
            .select({ one: sql`1` })
            .from(dataRoom)
            .where(
              and(
                eq(dataRoom.id, LinkTable.dataRoomId),
                eq(dataRoom.ownerId, ownUserId),
              ),
            ),
        ),
        // Library collect links (no document/room): destination folder
        // owner sees their own links (mirrors getCollectVisits).
        exists(
          db
            .select({ one: sql`1` })
            .from(node)
            .where(
              and(
                eq(node.id, LinkTable.fileRequestNodeId),
                eq(node.organizationId, params.organizationId),
                eq(node.ownerId, ownUserId),
              ),
            ),
        ),
      ),
    );
  }

  if (params.groupId) {
    conds.push(eq(LinkTable.groupId, params.groupId));
  }

  if (params.name?.trim()) {
    const pattern = `%${escapeLikePattern(params.name.trim())}%`;
    conds.push(
      orAll(ilike(LinkTable.name, pattern), ilike(LinkTable.key, pattern)),
    );
  }

  if (params.linkType && params.linkType.length > 0) {
    conds.push(inArray(LinkTable.linkType, params.linkType));
  }

  applyLinkExpiresAt(conds, params.expiresAtRange);
  applyLinkStatusFilter(conds, params.linkStatus);
  applyLinkExpiresFilter(conds, params.linkExpiration);
  applyLinkDownloadFilter(conds, params.allowDownloadFilter);
  applyLinkAudienceFilter(conds, params.dataroomAudience);
  applyLinkAdvancedFilters(conds, params.advancedFilters);

  const rawTagIds = (params.tagIds ?? [])
    .map((id) => id.trim())
    .filter((id) => id.length > 0);
  const validTagIds = rawTagIds.filter(isUuid);
  if (rawTagIds.length > 0 && validTagIds.length === 0) {
    // Present-but-all-malformed must narrow to nothing, not widen.
    conds.push(sql`false`);
  }
  if (validTagIds.length > 0) {
    conds.push(
      exists(
        db
          .select({ one: sql`1` })
          .from(LinkTag)
          .innerJoin(Tag, eq(LinkTag.tagId, Tag.id))
          .where(
            and(
              eq(LinkTag.linkId, LinkTable.id),
              inArray(Tag.id, validTagIds),
              eq(Tag.organizationId, params.organizationId),
            ),
          ),
      ),
    );
  }

  applyLinkCreatedAt(conds, params.createdAt);

  const domainIds = params.domain?.filter((value) => value.length > 0);
  if (domainIds && domainIds.length > 0) {
    const domainConds: SQL[] = [];
    for (const value of domainIds) {
      if (value === LINK_DEFAULT_DOMAIN_VALUE) {
        domainConds.push(isNull(LinkTable.domainId));
      } else {
        domainConds.push(eq(LinkTable.domainId, value));
      }
    }
    conds.push(orAll(...domainConds));
  }

  return andAll(...conds);
}

function buildLinkListOrderBy(sort: Array<{ id: string; desc: boolean }>) {
  const mapped =
    sort.length > 0
      ? sort
          .map((item) => {
            const dbField = LINK_LIST_FIELD_MAP[item.id];
            if (dbField) {
              const column = LinkTable[dbField];
              return item.desc ? desc(column) : asc(column);
            }

            if (item.id === "views") {
              return item.desc
                ? desc(LinkTable.viewsCount)
                : asc(LinkTable.viewsCount);
            }

            return null;
          })
          .filter((item): item is ReturnType<typeof asc> => item !== null)
      : [desc(LinkTable.updatedAt)];

  const primary = mapped.length > 0 ? mapped : [desc(LinkTable.updatedAt)];
  // Covering indexes end with id ASC; keyset pages use a separate order.
  return [...primary, asc(LinkTable.id)];
}

async function fetchLinkRows(options: {
  where: SQL;
  orderBy: ReturnType<typeof buildLinkListOrderBy>;
  needsAccessListFields: boolean;
  offset?: number | undefined;
  limit?: number | undefined;
}): Promise<LinkRow[]> {
  let idQuery = db
    .select({ id: LinkTable.id })
    .from(LinkTable)
    .where(options.where)
    .orderBy(...options.orderBy)
    .$dynamic();
  if (options.offset !== undefined) idQuery = idQuery.offset(options.offset);
  if (options.limit !== undefined) idQuery = idQuery.limit(options.limit);

  const idRows = await idQuery;
  const ids = idRows.map((idRow) => idRow.id);
  if (ids.length === 0) return [];

  const [linkRows, tagRows, campaignCountRows, accessListRows] =
    await Promise.all([
      db
        .select({
          id: LinkTable.id,
          name: LinkTable.name,
          description: LinkTable.description,
          key: LinkTable.key,
          domainId: LinkTable.domainId,
          domainSlug: Domain.slug,
          linkType: LinkTable.linkType,
          expiresAt: LinkTable.expiresAt,
          emailProtected: LinkTable.emailProtected,
          emailAuthenticated: LinkTable.emailAuthenticated,
          allowDownload: LinkTable.allowDownload,
          hasPassword:
            sql<boolean>`(${LinkTable.password} is not null and ${LinkTable.password} <> '')`.as(
              "hasPassword",
            ),
          enableScreenshotProtection: LinkTable.enableScreenshotProtection,
          enableScreenFencing: LinkTable.enableScreenFencing,
          enableWatermark: LinkTable.enableWatermark,
          enableAgreement: LinkTable.enableAgreement,
          enableEmbed: LinkTable.enableEmbed,
          isActive: LinkTable.isActive,
          isArchived: LinkTable.isArchived,
          viewsCount: LinkTable.viewsCount,
          createdAt: LinkTable.createdAt,
          updatedAt: LinkTable.updatedAt,
          documentId: LinkTable.documentId,
          dataRoomId: LinkTable.dataRoomId,
          groupId: LinkTable.groupId,
          audienceType: LinkTable.audienceType,
          groupName: ViewerGroup.name,
        })
        .from(LinkTable)
        .leftJoin(Domain, eq(LinkTable.domainId, Domain.id))
        .leftJoin(ViewerGroup, eq(LinkTable.groupId, ViewerGroup.id))
        .where(inArray(LinkTable.id, ids)),
      db
        .select({
          linkId: LinkTag.linkId,
          tagId: Tag.id,
          tagName: Tag.name,
          tagColor: Tag.color,
        })
        .from(LinkTag)
        .innerJoin(Tag, eq(LinkTag.tagId, Tag.id))
        .where(inArray(LinkTag.linkId, ids)),
      db
        .select({
          linkId: LinkInvitationCampaign.linkId,
          count: count(LinkInvitationCampaign.id),
        })
        .from(LinkInvitationCampaign)
        .where(inArray(LinkInvitationCampaign.linkId, ids))
        .groupBy(LinkInvitationCampaign.linkId),
      options.needsAccessListFields
        ? db
            .select({
              id: LinkTable.id,
              allowList: LinkTable.allowList,
              denyList: LinkTable.denyList,
            })
            .from(LinkTable)
            .where(inArray(LinkTable.id, ids))
        : Promise.resolve(
            [] as Array<{
              id: string;
              allowList: string[] | null;
              denyList: string[] | null;
            }>,
          ),
    ]);

  const accessListsByLinkId = new Map(
    accessListRows.map((row) => [row.id, row]),
  );

  const tagsByLinkId = new Map<
    string,
    Array<{ Tag: { id: string; name: string; color: string | null } }>
  >();
  for (const row of tagRows) {
    const entry = {
      Tag: { id: row.tagId, name: row.tagName, color: row.tagColor },
    };
    const list = tagsByLinkId.get(row.linkId);
    if (list) list.push(entry);
    else tagsByLinkId.set(row.linkId, [entry]);
  }

  const campaignsByLinkId = new Map<string, number>();
  for (const row of campaignCountRows) {
    campaignsByLinkId.set(row.linkId, row.count);
  }

  const byId = new Map(
    linkRows.map((row) => {
      const accessList = accessListsByLinkId.get(row.id);
      const mapped: LinkRow = {
        id: row.id,
        name: row.name,
        description: row.description,
        key: row.key,
        domainId: row.domainId,
        Domain: row.domainSlug ? { slug: row.domainSlug } : null,
        linkType: row.linkType,
        expiresAt: row.expiresAt,
        emailProtected: row.emailProtected,
        emailAuthenticated: row.emailAuthenticated,
        allowDownload: row.allowDownload,
        hasPassword: Boolean(row.hasPassword),
        enableScreenshotProtection: row.enableScreenshotProtection,
        enableScreenFencing: row.enableScreenFencing,
        enableWatermark: row.enableWatermark,
        enableAgreement: row.enableAgreement,
        enableEmbed: row.enableEmbed,
        ...(options.needsAccessListFields
          ? {
              allowList: accessList?.allowList ?? [],
              denyList: accessList?.denyList ?? [],
            }
          : {}),
        isActive: row.isActive,
        isArchived: row.isArchived,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        documentId: row.documentId,
        dataRoomId: row.dataRoomId,
        groupId: row.groupId,
        audienceType: row.audienceType,
        ViewerGroup:
          row.groupId && row.groupName
            ? { id: row.groupId, name: row.groupName }
            : null,
        LinkTags: tagsByLinkId.get(row.id) ?? [],
        viewsCount: row.viewsCount,
        invitationCampaignsCount: campaignsByLinkId.get(row.id) ?? 0,
      };
      return [row.id, mapped] as const;
    }),
  );

  return ids.flatMap((id) => {
    const row = byId.get(id);
    return row ? [row] : [];
  });
}

async function mapLinkRowsToItems(rows: LinkRow[]): Promise<Link[]> {
  return rows.map((link) => ({
    id: link.id,
    name: link.name,
    description: link.description,
    key: link.key,
    domainId: link.domainId,
    domain: link.Domain,
    linkType: link.linkType,
    expiresAt: link.expiresAt,
    emailProtected: link.emailProtected,
    emailAuthenticated: link.emailAuthenticated,
    allowDownload: link.allowDownload,
    hasPassword: link.hasPassword,
    enableScreenshotProtection: link.enableScreenshotProtection,
    enableScreenFencing: link.enableScreenFencing,
    enableWatermark: link.enableWatermark,
    enableAgreement: link.enableAgreement,
    enableEmbed: link.enableEmbed,
    isActive: link.isActive,
    isArchived: link.isArchived,
    createdAt: link.createdAt,
    updatedAt: link.updatedAt,
    documentId: link.documentId,
    dataRoomId: link.dataRoomId,
    groupId: link.groupId,
    audienceType: link.audienceType,
    group: link.ViewerGroup
      ? {
          id: link.ViewerGroup.id,
          name: link.ViewerGroup.name,
        }
      : null,
    tags: link.LinkTags.map((linkTag) => ({
      id: linkTag.Tag.id,
      name: linkTag.Tag.name,
      color: linkTag.Tag.color,
    })),
    _count: {
      views: link.viewsCount,
      invitationCampaigns: link.invitationCampaignsCount,
    },
  }));
}

const _getLinks = async (params: LinksOptions): Promise<Links> => {
  const where = buildLinkWhere(params);

  if (params.take !== undefined) {
    if (params.sort) {
      throw new Error("A keyset window requires the default order");
    }
    const order = params.order ?? "desc";
    const rows = await fetchLinkRows({
      where:
        (params.after ?? params.before)
          ? andAll(
              where,
              keysetCondition(
                LinkTable.createdAt,
                LinkTable.id,
                (params.after ?? params.before) as CursorPosition,
                order,
              ),
            )
          : where,
      orderBy:
        order === "asc"
          ? [asc(LinkTable.createdAt), asc(LinkTable.id)]
          : [desc(LinkTable.createdAt), desc(LinkTable.id)],
      needsAccessListFields: false,
      limit: Math.max(1, Math.min(101, params.take)),
    });
    const links = await mapLinkRowsToItems(rows);
    return { links, total: links.length, pageCount: 1, servedPage: 1 };
  }

  const perPage = Math.max(1, Math.min(100, params.perPage ?? 10));
  const window = boundedPage(params.page ?? 1, perPage);
  const sort = params.sort ?? [{ id: "updatedAt", desc: true }];
  const orderBy = buildLinkListOrderBy(sort);
  const needsAccessListFields = linkAccessListFiltersActive(params);

  if (params.countOnly) {
    const total = await db.$count(LinkTable, where);
    return {
      links: [],
      total,
      pageCount: boundedPageCount(Math.ceil(total / perPage), perPage),
      servedPage: window.page,
    };
  }

  const [total, linksResult] = await Promise.all([
    db.$count(LinkTable, where),
    fetchLinkRows({
      where,
      orderBy,
      needsAccessListFields,
      offset: window.offset,
      limit: perPage,
    }),
  ]);

  const links = await mapLinkRowsToItems(linksResult);
  return {
    links,
    total,
    pageCount: boundedPageCount(Math.ceil(total / perPage), perPage),
    servedPage: window.page,
  };
};

export const getLinks = cache((params: LinksOptions) => {
  const key = `links:${JSON.stringify(params)}`;
  return singleflight(key, () => _getLinks(params));
});
