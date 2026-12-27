/* @license Enterprise */

import "server-only";

import { db, desc } from "@hvelv/db";

import type {
  InviteTemplate,
  InviteTemplateMeta,
} from "@/lib/types/inviteTemplate";

export type {
  InviteTemplate,
  InviteTemplateMeta,
} from "@/lib/types/inviteTemplate";

const metaColumns = {
  id: true,
  name: true,
  linkTypeContext: true,
  isDefault: true,
  createdAt: true,
  updatedAt: true,
} as const;

const contentColumns = {
  subject: true,
  body: true,
} as const;

export async function listInviteTemplates(args: {
  organizationId: string;
  withContent?: boolean | undefined;
}): Promise<InviteTemplateMeta[] | InviteTemplate[]> {
  const rows = await db.query.LinkInvitationTemplate.findMany({
    columns: args.withContent
      ? { ...metaColumns, ...contentColumns }
      : metaColumns,
    where: { organizationId: args.organizationId },
    orderBy: (t) => [desc(t.isDefault), desc(t.updatedAt), desc(t.id)],
  });
  return rows.map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function getInviteTemplate(args: {
  organizationId: string;
  templateId: string;
}): Promise<InviteTemplate | null> {
  const row = await db.query.LinkInvitationTemplate.findFirst({
    columns: { ...metaColumns, ...contentColumns },
    where: { id: args.templateId, organizationId: args.organizationId },
  });

  if (!row) return null;
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
