import "server-only";

import { and, asc, db, eq, inArray, ne, sql, type DbOrTx } from "@hvelv/db";
import { dataRoom, Tag, Viewer, ViewerGroup } from "@hvelv/db/schema";
import { TAG_COLOR_PATTERN } from "@hvelv/shared/lib/tagColor";
import { hasInvalidTagNameChars } from "@hvelv/shared/lib/tagName";

import { assertCapTx, claimCapTx, lockCap } from "@/features/billing/server";
import { tagNameKey } from "@/features/tags/shared/nameKey";
import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { isUniqueViolation } from "@/lib/db/pgDriverError";
import { andAll } from "@/lib/db/sqlPredicates";

type TagError = "conflict" | "not_found" | "bad_request" | "failed";

/** Core write funnel validates even when callers forget to. */
function normalizeTagInput(
  name: string,
  color: string | null | undefined,
): { name: string; color: string | null } | null {
  const normalizedName = name.trim().normalize("NFC");
  if (normalizedName.length === 0 || normalizedName.length > 255) return null;
  if (hasInvalidTagNameChars(normalizedName)) return null;
  if (color != null && !TAG_COLOR_PATTERN.test(color)) return null;
  return { name: normalizedName, color: color?.toLowerCase() ?? null };
}

export interface TagRecord {
  id: string;
  name: string;
  color: string | null;
  organizationId: string;
  createdAt: Date;
}

export type TagOutcome<T> =
  { ok: true; data: T } | { ok: false; error: TagError };

function serialize(tag: {
  id: string;
  name: string;
  color: string | null;
  organizationId: string;
  createdAt: Date;
}): TagRecord {
  return {
    id: tag.id,
    name: tag.name,
    color: tag.color,
    organizationId: tag.organizationId,
    createdAt: tag.createdAt,
  };
}

/** JS and PG lowercasing diverge for non-ASCII (e.g. U+0130): index ASCII, JS-scan the rest. */
const hasNonAscii = (value: string) =>
  [...value].some((char) => (char.codePointAt(0) ?? 0) > 0x7f);

function canonicalNameExpr(nameColumn: typeof Tag.name) {
  return sql`lower(btrim(normalize(${nameColumn}, NFC)))`;
}

async function nameIsTaken(
  tx: DbOrTx,
  organizationId: string,
  name: string,
  exceptTagId?: string,
): Promise<boolean> {
  const candidateKey = tagNameKey(name);
  const filter = andAll(
    eq(Tag.organizationId, organizationId),
    ...(hasNonAscii(candidateKey)
      ? []
      : [eq(canonicalNameExpr(Tag.name), candidateKey)]),
    ...(exceptTagId ? [ne(Tag.id, exceptTagId)] : []),
  );
  const rows = await tx.query.Tag.findMany({
    columns: { name: true },
    where: { RAW: () => filter },
  });
  return rows.some((row) => tagNameKey(row.name) === candidateKey);
}

function scrubTagId(tagId: string) {
  return sql`(SELECT COALESCE(jsonb_agg(value), '[]'::jsonb) FROM jsonb_array_elements(tags) AS value WHERE value <> to_jsonb(${tagId}::text))`;
}

export async function createTagCore(
  organizationId: string,
  input: { name: string; color?: string | null | undefined },
): Promise<TagOutcome<{ tag: TagRecord }>> {
  return db.transaction(async (tx) => {
    await claimCapTx(tx, organizationId, "tags");

    const normalized = normalizeTagInput(input.name, input.color);
    if (!normalized) {
      return { ok: false, error: "bad_request" } as const;
    }
    const { name, color } = normalized;
    await advisoryXactLock(
      tx,
      `tag-name:${organizationId}:${tagNameKey(name)}`,
    );
    if (await nameIsTaken(tx, organizationId, name)) {
      return { ok: false, error: "conflict" } as const;
    }

    try {
      const [tag] = await tx
        .insert(Tag)
        .values({
          name,
          color,
          organizationId,
        })
        .returning({
          id: Tag.id,
          name: Tag.name,
          color: Tag.color,
          organizationId: Tag.organizationId,
          createdAt: Tag.createdAt,
        });

      if (!tag) {
        return { ok: false, error: "failed" } as const;
      }

      return { ok: true, data: { tag: serialize(tag) } } as const;
    } catch (error) {
      if (isUniqueViolation(error)) {
        return { ok: false, error: "conflict" } as const;
      }
      throw error;
    }
  });
}

export interface TagImportRecord {
  created: TagRecord[];
  skipped: string[];
}

/** Bulk-create imported tags; existing names are skipped and the cap charges new tags only. */
export async function importTagsCore(
  organizationId: string,
  inputs: readonly { name: string; color?: string | null | undefined }[],
): Promise<TagOutcome<TagImportRecord>> {
  if (inputs.length === 0) {
    return { ok: false, error: "bad_request" };
  }

  const normalizedInputs: Array<{
    name: string;
    color: string | null;
    key: string;
  }> = [];
  const inputKeys = new Set<string>();
  for (const input of inputs) {
    const normalized = normalizeTagInput(input.name, input.color);
    if (!normalized) {
      return { ok: false, error: "bad_request" };
    }
    const key = tagNameKey(normalized.name);
    if (inputKeys.has(key)) {
      return { ok: false, error: "bad_request" };
    }
    inputKeys.add(key);
    normalizedInputs.push({ ...normalized, key });
  }

  return db.transaction(async (tx) => {
    await lockCap(tx, organizationId, "tags");

    // Codepoint order (not localeCompare): lock acquisition order must be
    // identical across app servers regardless of default locale.
    const sorted = normalizedInputs.toSorted((a, b) =>
      a.key < b.key ? -1 : a.key > b.key ? 1 : 0,
    );
    for (const item of sorted) {
      await advisoryXactLock(tx, `tag-name:${organizationId}:${item.key}`);
    }

    const allAscii = [...inputKeys].every((key) => !hasNonAscii(key));
    const filter = andAll(
      eq(Tag.organizationId, organizationId),
      ...(allAscii
        ? [inArray(canonicalNameExpr(Tag.name), [...inputKeys])]
        : []),
    );
    const existingRows = await tx.query.Tag.findMany({
      columns: { name: true },
      where: { RAW: () => filter },
    });
    const existingKeys = new Set(
      existingRows
        .map((row) => tagNameKey(row.name))
        .filter((key) => inputKeys.has(key)),
    );

    const toCreate = normalizedInputs.filter(
      (item) => !existingKeys.has(item.key),
    );
    const skipped = normalizedInputs
      .filter((item) => existingKeys.has(item.key))
      .map((item) => item.name);

    if (toCreate.length === 0) {
      return { ok: true, data: { created: [], skipped } } as const;
    }

    await assertCapTx(tx, organizationId, "tags", toCreate.length);

    try {
      const inserted = await tx
        .insert(Tag)
        .values(
          toCreate.map(({ name, color }) => ({
            name,
            color,
            organizationId,
          })),
        )
        .returning({
          id: Tag.id,
          name: Tag.name,
          color: Tag.color,
          organizationId: Tag.organizationId,
          createdAt: Tag.createdAt,
        });

      return {
        ok: true,
        data: { created: inserted.map(serialize), skipped },
      } as const;
    } catch (error) {
      if (isUniqueViolation(error)) {
        return { ok: false, error: "conflict" } as const;
      }
      throw error;
    }
  });
}

export async function updateTagCore(
  organizationId: string,
  input: {
    tagId: string;
    name?: string | undefined;
    color?: string | null | undefined;
  },
): Promise<TagOutcome<{ tag: TagRecord }>> {
  return db.transaction(async (tx) => {
    // Read unlocked so the name advisory is taken BEFORE the row lock:
    // create/import take it first and then insert, so the order must match.
    const current = await tx
      .select({ id: Tag.id, name: Tag.name })
      .from(Tag)
      .where(
        and(eq(Tag.id, input.tagId), eq(Tag.organizationId, organizationId)),
      )
      .limit(1);
    const snapshot = current[0];
    if (!snapshot) {
      return { ok: false, error: "not_found" } as const;
    }

    const normalized = normalizeTagInput(
      input.name ?? snapshot.name,
      input.color,
    );
    if (!normalized) {
      return { ok: false, error: "bad_request" } as const;
    }
    const { name } = normalized;
    const color = input.color !== undefined ? normalized.color : undefined;

    if (tagNameKey(name) !== tagNameKey(snapshot.name)) {
      await advisoryXactLock(
        tx,
        `tag-name:${organizationId}:${tagNameKey(name)}`,
      );
    }

    const locked = await tx
      .select({ id: Tag.id, name: Tag.name })
      .from(Tag)
      .where(
        and(eq(Tag.id, input.tagId), eq(Tag.organizationId, organizationId)),
      )
      .for("update")
      .limit(1);
    const existing = locked[0];
    if (!existing) {
      return { ok: false, error: "not_found" } as const;
    }
    // Renamed while waiting: report a retryable conflict instead of clobbering.
    if (tagNameKey(existing.name) !== tagNameKey(snapshot.name)) {
      return { ok: false, error: "conflict" } as const;
    }
    if (
      tagNameKey(name) !== tagNameKey(existing.name) &&
      (await nameIsTaken(tx, organizationId, name, input.tagId))
    ) {
      return { ok: false, error: "conflict" } as const;
    }

    try {
      const [tag] = await tx
        .update(Tag)
        .set({
          name,
          ...(color !== undefined ? { color } : {}),
          updatedAt: new Date(),
        })
        .where(
          and(eq(Tag.id, input.tagId), eq(Tag.organizationId, organizationId)),
        )
        .returning({
          id: Tag.id,
          name: Tag.name,
          color: Tag.color,
          organizationId: Tag.organizationId,
          createdAt: Tag.createdAt,
        });

      if (!tag) {
        return { ok: false, error: "not_found" } as const;
      }

      return { ok: true, data: { tag: serialize(tag) } } as const;
    } catch (error) {
      if (isUniqueViolation(error)) {
        return { ok: false, error: "conflict" } as const;
      }
      throw error;
    }
  });
}

export async function deleteTagCore(
  organizationId: string,
  tagId: string,
): Promise<TagOutcome<{ deleted: true }>> {
  return db.transaction(async (tx) => {
    type TagsColumn =
      typeof dataRoom.tags | typeof Viewer.tags | typeof ViewerGroup.tags;
    const hasTagId = (col: TagsColumn, id: string) =>
      and(sql`jsonb_typeof(${col}) = 'array'`, sql`${col} ? ${id}`);

    // Global lock order is entity rows before Tag rows (tag assignment
    // transactions lock the room/link/viewer first, then the tags). Delete
    // must take the same order or it deadlocks against an in-flight assign.
    for (const [table, column] of [
      [dataRoom, dataRoom.tags],
      [Viewer, Viewer.tags],
      [ViewerGroup, ViewerGroup.tags],
    ] as const) {
      await tx
        .select({ id: table.id })
        .from(table)
        .where(
          and(
            eq(table.organizationId, organizationId),
            hasTagId(column, tagId),
          ),
        )
        .orderBy(asc(table.id))
        .for("update");
    }

    const deleted = await tx
      .delete(Tag)
      .where(and(eq(Tag.id, tagId), eq(Tag.organizationId, organizationId)))
      .returning({ id: Tag.id });

    const removed = deleted[0]?.id;
    if (!removed) {
      return { ok: false, error: "not_found" } as const;
    }

    await tx
      .update(dataRoom)
      .set({ tags: scrubTagId(removed), updatedAt: new Date() })
      .where(
        and(
          eq(dataRoom.organizationId, organizationId),
          hasTagId(dataRoom.tags, removed),
        ),
      );
    await tx
      .update(Viewer)
      .set({ tags: scrubTagId(removed), updatedAt: new Date() })
      .where(
        and(
          eq(Viewer.organizationId, organizationId),
          hasTagId(Viewer.tags, removed),
        ),
      );
    await tx
      .update(ViewerGroup)
      .set({ tags: scrubTagId(removed), updatedAt: new Date() })
      .where(
        and(
          eq(ViewerGroup.organizationId, organizationId),
          hasTagId(ViewerGroup.tags, removed),
        ),
      );

    return { ok: true, data: { deleted: true } } as const;
  });
}
