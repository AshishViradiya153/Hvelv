import "server-only";

import { z } from "zod";

import { and, db, eq } from "@hvelv/db";
import { Link as LinkTable } from "@hvelv/db/schema";
import {
  linkIdSchema,
  organizationIdSchema,
  type LinkId,
  type OrganizationId,
} from "@hvelv/shared/lib/ids";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import { newContentFormEnum } from "@/features/datarooms/server/rooms/newContentPolicy";
import { buildLinkDispatch } from "@/features/links/server/core/linkDispatch";
import { revalidateLinks } from "@/features/links/server/status/cacheTags";
import { resolveLinkNewContentPolicy } from "@/features/sharing/server/permissions/syncNewLinkPerms";
import { roomVisibleToActor } from "@/lib/api/roomExclusion";
import { auditLink, LINK_ACT } from "@/lib/audit/dataroomAdminAudit";
import { linkActionMessages } from "@/lib/i18n/linkActionMessages";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

const roomNewFilesPolicySchema = z.object({
  linkId: linkIdSchema,
  organizationId: organizationIdSchema,
  dataroomNewContentPermissionPolicy: newContentFormEnum,
});

interface RoomLinkPolicyOptions {
  linkId: LinkId;
  organizationId: OrganizationId;
  dataroomNewContentPermissionPolicy: z.infer<typeof newContentFormEnum>;
}

/** Updates only `Link.dataroomNewContentPermissionPolicy` (File permissions UI). */
export const updateRoomNewFilesPolicy = withActionAuthAndOrg<
  RoomLinkPolicyOptions,
  void
>(
  async (
    context: OrgActionContext,
    params: RoomLinkPolicyOptions,
  ): Promise<ActionOutcome<void>> => {
    const translate = await serverMsgTranslator();
    const messages = linkActionMessages;
    const validated = roomNewFilesPolicySchema.parse(params);
    const organizationId = context.organization.id;

    const link = await db.query.Link.findFirst({
      columns: {
        id: true,
        name: true,
        dataRoomId: true,
        linkType: true,
        dataroomNewContentPermissionPolicy: true,
      },
      where: {
        id: validated.linkId,
        organizationId,
        linkType: "DATAROOM_LINK",
        dataRoomId: { isNotNull: true },
      },
    });
    // Excluded members cannot change a room they cannot see.
    if (
      !link ||
      !(await roomVisibleToActor(link.dataRoomId, {
        userId: context.user.id,
        scope: contentScopeForRole(context.role),
      }))
    ) {
      return {
        success: false,
        error: translate(messages.dataroomLinkNotFound),
      };
    }

    // "Apply my account default" stores that default now: see
    // resolveLinkNewContentPolicy.
    const nextPolicy = await resolveLinkNewContentPolicy(
      db,
      context.user.id,
      validated.dataroomNewContentPermissionPolicy,
    );
    if (link.dataroomNewContentPermissionPolicy === nextPolicy) {
      return { success: true, data: undefined };
    }

    const dispatch = await db.transaction(async (tx) => {
      await tx
        .update(LinkTable)
        .set({
          dataroomNewContentPermissionPolicy: nextPolicy,
        })
        .where(
          and(
            eq(LinkTable.id, link.id),
            eq(LinkTable.organizationId, organizationId),
          ),
        );
      await revalidateLinks(tx, [link.id]);

      return buildLinkDispatch({
        tx,
        organizationId,
        action: "updated",
        link: {
          id: link.id,
          documentId: null,
          dataRoomId: link.dataRoomId,
          linkType: link.linkType,
        },
        userId: context.user.id,
        updatedFields: ["dataroomNewContentPermissionPolicy"],
      });
    });

    enqueueWebhooks(organizationId, dispatch);

    auditLink(organizationId, context.user, link, LINK_ACT.updated);

    return { success: true, data: undefined };
  },
  {
    minRole: "admin",
  },
);
