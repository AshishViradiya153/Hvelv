import "server-only";

import { db, desc, eq, isNull, sql } from "@hvelv/db";

import {
  applyVarsHtml,
  applyVarsText,
  defaultSubject,
  type InviteContext,
  type TemplateVars,
} from "@/features/sharing/shared/invitations/shared.ts";
import { andAll, orAll } from "@/lib/db/sqlPredicates";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { sanitizeRichTextHtmlServer } from "@/lib/utils/sanitizeRichTextServer";

export interface ResolvedContent {
  subject: string;
  body: string;
  templateId: string | null;
}

function resolveBody(source: string, vars: TemplateVars): string {
  return sanitizeRichTextHtmlServer(applyVarsHtml(source, vars));
}

export async function resolveContent(args: {
  organizationId: string;
  linkTypeContext: InviteContext;
  subject?: string | null | undefined;
  customMessage?: string | null | undefined;
  templateId?: string | null | undefined;
  variables: TemplateVars;
}): Promise<ResolvedContent> {
  const vars = args.variables;
  const tr = await serverMsgTranslator();

  if (args.templateId) {
    const template = await db.query.LinkInvitationTemplate.findFirst({
      where: { id: args.templateId, organizationId: args.organizationId },
    });
    if (template) {
      const subjectSrc = args.subject?.trim() || template.subject;
      const bodySrc = args.customMessage?.trim() || template.body;
      return {
        subject: applyVarsText(subjectSrc, vars),
        body: resolveBody(bodySrc, vars),
        templateId: template.id,
      };
    }
  }

  if (args.subject?.trim() || args.customMessage?.trim()) {
    return {
      subject: applyVarsText(
        args.subject?.trim() ||
          defaultSubject(
            args.linkTypeContext,
            args.variables.organizationName,
            args.variables.contentName,
            tr,
          ),
        vars,
      ),
      body: resolveBody(args.customMessage?.trim() ?? "", vars),
      templateId: null,
    };
  }

  const defaultTemplate = await db.query.LinkInvitationTemplate.findFirst({
    where: {
      RAW: (t) =>
        andAll(
          eq(t.organizationId, args.organizationId),
          eq(t.isDefault, true),
          orAll(
            eq(t.linkTypeContext, args.linkTypeContext),
            isNull(t.linkTypeContext),
          ),
        ),
    },
    orderBy: (t) => [
      sql`case when ${t.linkTypeContext} is null then 1 else 0 end`,
      desc(t.updatedAt),
      desc(t.id),
    ],
  });

  if (defaultTemplate) {
    return {
      subject: applyVarsText(defaultTemplate.subject, vars),
      body: resolveBody(defaultTemplate.body, vars),
      templateId: defaultTemplate.id,
    };
  }

  return {
    subject: defaultSubject(
      args.linkTypeContext,
      args.variables.organizationName,
      args.variables.contentName,
      tr,
    ),
    body: "",
    templateId: null,
  };
}
