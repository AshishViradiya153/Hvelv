import "server-only";

import { createHash } from "node:crypto";

import { asc, count, db, desc, eq, sql } from "@hvelv/db";
import { LinkTag, Tag as TagTable } from "@hvelv/db/schema";

import { singleflight } from "@/lib/utils/async/singleflight";

export interface Tag {
  id: string;
  name: string;
  color: string | null;
  createdAt: Date;
  updatedAt: Date;
  _count: {
    links: number;
  };
}

export interface TagsVersion {
  count: number;
  /** Epoch microseconds as digits: µs precision without ETag-invalid chars. */
  maxUpdatedAt: string;
  /** Must invalidate the catalog on link reassignment, which leaves `TagTable.updatedAt` untouched. */
  linkCount: number;
  /** Latest LinkTag assignment; a same-count swap must still bust the ETag. */
  maxLinkTagAt: string;
  /** Hash of recent tag rows: busts on same-ms renames the timestamps miss. */
  fingerprint: string;
}

interface TagsOptions {
  organizationId: string;
}

export async function getTagsVersion(
  organizationId: string,
): Promise<TagsVersion> {
  return singleflight(`tags-version:${organizationId}`, () =>
    loadTagsVersion(organizationId),
  );
}

async function loadTagsVersion(organizationId: string): Promise<TagsVersion> {
  const [tagAgg, linkAgg, recentTags] = await Promise.all([
    db
      .select({
        count: count(),
        maxUpdatedAt: sql<
          string | null
        >`(extract(epoch from max(${TagTable.updatedAt})) * 1000000)::bigint::text`,
      })
      .from(TagTable)
      .where(eq(TagTable.organizationId, organizationId)),
    db
      .select({
        linkCount: count(),
        maxLinkTagAt: sql<
          string | null
        >`(extract(epoch from max(${LinkTag.createdAt})) * 1000000)::bigint::text`,
      })
      .from(LinkTag)
      .innerJoin(TagTable, eq(LinkTag.tagId, TagTable.id))
      .where(eq(TagTable.organizationId, organizationId)),
    db
      .select({
        id: TagTable.id,
        name: TagTable.name,
        color: TagTable.color,
        updatedAt: sql<string>`${TagTable.updatedAt}::text`,
      })
      .from(TagTable)
      .where(eq(TagTable.organizationId, organizationId))
      .orderBy(desc(TagTable.updatedAt), asc(TagTable.id))
      .limit(50),
  ]);
  const tag = tagAgg[0];
  const link = linkAgg[0];
  const fingerprint = createHash("sha256")
    .update(
      recentTags
        .map(
          (row) => `${row.id}:${row.name}:${row.color ?? ""}:${row.updatedAt}`,
        )
        .join("|"),
    )
    .digest("hex")
    .slice(0, 12);

  return {
    count: tag?.count ?? 0,
    maxUpdatedAt: tag?.maxUpdatedAt ?? "",
    linkCount: link?.linkCount ?? 0,
    maxLinkTagAt: link?.maxLinkTagAt ?? "",
    fingerprint,
  };
}

export function buildTagsEtag(version: TagsVersion): string {
  return `"${version.count}-${version.maxUpdatedAt}-l${version.linkCount}-${version.maxLinkTagAt}-f${version.fingerprint}"`;
}

export async function getTags(params: TagsOptions): Promise<Tag[]> {
  const [tags, linkCountRows] = await Promise.all([
    db
      .select({
        id: TagTable.id,
        name: TagTable.name,
        color: TagTable.color,
        createdAt: TagTable.createdAt,
        updatedAt: TagTable.updatedAt,
      })
      .from(TagTable)
      .where(eq(TagTable.organizationId, params.organizationId))
      .orderBy(desc(TagTable.createdAt), asc(TagTable.id)),
    db
      .select({
        tagId: LinkTag.tagId,
        n: count(),
      })
      .from(LinkTag)
      .innerJoin(TagTable, eq(LinkTag.tagId, TagTable.id))
      .where(eq(TagTable.organizationId, params.organizationId))
      .groupBy(LinkTag.tagId),
  ]);

  const linksByTagId = new Map<string, number>();
  for (const row of linkCountRows) {
    linksByTagId.set(row.tagId, row.n);
  }

  return tags.map((t) => ({
    id: t.id,
    name: t.name,
    color: t.color,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
    _count: { links: linksByTagId.get(t.id) ?? 0 },
  }));
}
