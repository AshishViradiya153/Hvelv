"use server";

import { z } from "zod";

import { db, eq, inArray, type SQL } from "@hvelv/db";
import { MAX_TAGS_PER_ENTITY } from "@hvelv/shared/api/schemas/v1-writes";
import { organizationIdSchema } from "@hvelv/shared/lib/ids";

import { withActionAuthAndOrg } from "@/features/auth/server/flows/actionMiddleware";
import { jsonTagAnyOfSql } from "@/features/content/server/queries/tags/jsonTagWhere";
import { firstZodMessage } from "@/lib/api/errors";
import { andAll } from "@/lib/db/sqlPredicates";

const MAX_INVITE_IDS = 500;

const contactEmailsSchema = z
  .object({
    organizationId: organizationIdSchema,
    viewerIds: z.array(z.string()).max(MAX_INVITE_IDS).optional(),
    tagIds: z.array(z.string()).max(MAX_TAGS_PER_ENTITY).optional(),
    isArchived: z.boolean().optional(),
  })
  .refine(
    (data) =>
      (data.viewerIds?.length ?? 0) > 0 || (data.tagIds?.length ?? 0) > 0,
    {
      error: "Provide viewerIds or tagIds",
    },
  );

export const contactEmailsForInvite = withActionAuthAndOrg<
  z.infer<typeof contactEmailsSchema>,
  { emails: string[] }
>(
  async (context, params) => {
    const parsed = contactEmailsSchema.safeParse(params);
    if (!parsed.success) {
      return { success: false, error: firstZodMessage(parsed.error) };
    }

    const organizationId = context.organization.id;
    const { viewerIds, tagIds, isArchived = false } = parsed.data;

    const viewersRaw = await db.query.Viewer.findMany({
      columns: { id: true, email: true },
      where: {
        RAW: (t) => {
          const conds: SQL[] = [
            eq(t.organizationId, organizationId),
            eq(t.isArchived, isArchived),
          ];
          if (viewerIds?.length) {
            conds.push(inArray(t.id, viewerIds));
          }
          const tagExpr = jsonTagAnyOfSql(t.tags, tagIds);
          if (tagExpr) {
            conds.push(tagExpr);
          }
          return andAll(...conds);
        },
      },
      orderBy: { email: "asc" },
    });

    const viewers = viewersRaw;

    const seen = new Set<string>();
    const emails: string[] = [];
    for (const viewer of viewers) {
      const email = viewer.email.trim().toLowerCase();
      if (!email || seen.has(email)) continue;
      seen.add(email);
      emails.push(email);
    }

    return { success: true, data: { emails } };
  },
  { minRole: "member" },
);
