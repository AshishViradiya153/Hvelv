/* @license Enterprise */

"use server";

import { z } from "zod";

import { and, db, eq, isNull } from "@hvelv/db";
import {
  LinkInvitationTemplate,
  OrgInvitationSettings,
} from "@hvelv/db/schema";
import { nameField } from "@hvelv/shared/api/schemas/v1-writes";
import { organizationIdSchema } from "@hvelv/shared/lib/ids";

import { withActionAuthAndOrg } from "@/features/auth/server/flows/actionMiddleware";
import { featureAllowed } from "@/features/billing/server/assertPlanLimit";
import {
  MSG_MAX_LEN,
  type InviteContext,
} from "@/features/sharing/shared/invitations/shared";
import { firstZodMessage } from "@/lib/api/errors";
import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { sanitizeRichTextHtmlServer } from "@/lib/utils/sanitizeRichTextServer";

const EMAIL_INVITES_DENIED =
  "Email invitations require the Advanced plan. Upgrade to send invitations.";

async function requireEmailInvites(organizationId: string): Promise<boolean> {
  return featureAllowed(organizationId, "emailInvites");
}

const templateSchema = z.object({
  organizationId: organizationIdSchema,
  name: nameField({ trim: true, max: 120 }),
  subject: z
    .string()
    .trim()
    .min(1, "Subject is required")
    .max(200, "Subject is too long"),
  body: z.string().max(MSG_MAX_LEN, "Message is too long"),
  linkTypeContext: z
    .enum(["DOCUMENT", "DATAROOM", "FILE_REQUEST"])
    .optional()
    .nullable(),
  isDefault: z.boolean().optional(),
});

export const upsertInviteTemplate = withActionAuthAndOrg<
  z.infer<typeof templateSchema> & { id?: string | undefined },
  { id: string }
>(
  async (context, params) => {
    const parsed = templateSchema.safeParse(params);
    if (!parsed.success) {
      return { success: false, error: firstZodMessage(parsed.error) };
    }

    const organizationId = context.organization.id;
    if (!(await requireEmailInvites(organizationId))) {
      return { success: false, error: EMAIL_INVITES_DENIED };
    }
    const data = { ...parsed.data, organizationId };
    const body = sanitizeRichTextHtmlServer(data.body);

    return db.transaction(async (tx) => {
      // Serialize default-flipping per (org, context): the unset-siblings +
      // set-default sequence is not atomic across concurrent writers.
      await advisoryXactLock(
        tx,
        `invite-template-default:${data.organizationId}:${data.linkTypeContext ?? ""}`,
      );
      // Resolve the target first — siblings are cleared only if it matches.
      const existing = params.id
        ? await tx.query.LinkInvitationTemplate.findFirst({
            columns: { id: true, isDefault: true },
            where: {
              id: params.id,
              organizationId: data.organizationId,
            },
          })
        : null;
      if (params.id && !existing) {
        return { success: false, error: "Template not found" };
      }

      // Unset isDefault keeps the current value; making a template default clears its siblings.
      const makingDefault = data.isDefault ?? existing?.isDefault ?? false;
      if (makingDefault) {
        await tx
          .update(LinkInvitationTemplate)
          .set({ isDefault: false, updatedAt: new Date() })
          .where(
            and(
              eq(LinkInvitationTemplate.organizationId, data.organizationId),
              data.linkTypeContext == null
                ? isNull(LinkInvitationTemplate.linkTypeContext)
                : eq(
                    LinkInvitationTemplate.linkTypeContext,
                    data.linkTypeContext,
                  ),
            ),
          );
      }

      if (params.id) {
        const [updated] = await tx
          .update(LinkInvitationTemplate)
          .set({
            name: data.name,
            subject: data.subject,
            body,
            linkTypeContext: data.linkTypeContext as InviteContext | null,
            isDefault: makingDefault,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(LinkInvitationTemplate.id, params.id),
              eq(LinkInvitationTemplate.organizationId, data.organizationId),
            ),
          )
          .returning({ id: LinkInvitationTemplate.id });

        if (!updated) {
          return { success: false, error: "Template not found" };
        }
        return { success: true, data: { id: updated.id } };
      }

      const [created] = await tx
        .insert(LinkInvitationTemplate)
        .values({
          organizationId: data.organizationId,
          name: data.name,
          subject: data.subject,
          body,
          linkTypeContext: data.linkTypeContext as InviteContext | null,
          isDefault: makingDefault,
        })
        .returning({ id: LinkInvitationTemplate.id });

      if (!created) {
        return { success: false, error: "Failed to create template" };
      }
      return { success: true, data: { id: created.id } };
    });
  },
  { minRole: "admin" },
);

export const deleteInviteTemplate = withActionAuthAndOrg<
  { id: string; organizationId: string },
  void
>(
  async (context, params) => {
    const organizationId = context.organization.id;
    if (!(await requireEmailInvites(organizationId))) {
      return { success: false, error: EMAIL_INVITES_DENIED };
    }
    await db
      .delete(LinkInvitationTemplate)
      .where(
        and(
          eq(LinkInvitationTemplate.id, params.id),
          eq(LinkInvitationTemplate.organizationId, organizationId),
        ),
      );
    return { success: true, data: undefined };
  },
  { minRole: "admin" },
);

const invitationSettingsSchema = z.object({
  organizationId: organizationIdSchema,
  defaultDistributionMode: z
    .enum(["SINGLE_LINK", "PER_RECIPIENT_LINK"])
    .optional(),
});

export const updateInviteSettings = withActionAuthAndOrg<
  z.infer<typeof invitationSettingsSchema>,
  void
>(
  async (context, params) => {
    const parsed = invitationSettingsSchema.safeParse(params);
    if (!parsed.success) {
      return { success: false, error: firstZodMessage(parsed.error) };
    }

    const organizationId = context.organization.id;
    if (!(await requireEmailInvites(organizationId))) {
      return { success: false, error: EMAIL_INVITES_DENIED };
    }
    const data = { ...parsed.data, organizationId };

    await db
      .insert(OrgInvitationSettings)
      .values({
        organizationId: data.organizationId,
        defaultDistributionMode: data.defaultDistributionMode ?? "SINGLE_LINK",
      })
      .onConflictDoUpdate({
        target: OrgInvitationSettings.organizationId,
        set: {
          ...(data.defaultDistributionMode !== undefined && {
            defaultDistributionMode: data.defaultDistributionMode,
          }),
          updatedAt: new Date(),
        },
      });

    return { success: true, data: undefined };
  },
  { minRole: "admin" },
);
