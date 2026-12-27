"use server";

import { z } from "zod";

import { and, db, eq, inArray } from "@hvelv/db";
import { ViewerGroup, ViewerGroupMembership } from "@hvelv/db/schema";
import {
  normalizeAccessEntry,
  parseAccessListText,
  splitAccessByKind,
} from "@hvelv/shared/lib/accessList";
import { organizationIdSchema } from "@hvelv/shared/lib/ids";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { contentScopeForRole, isAdmin } from "@/features/auth/shared/roles";
import { isEmailMatched } from "@/features/auth/shared/utils/authUtils";
import {
  actionRoomActor,
  dataroomWritableError,
} from "@/features/datarooms/server/rooms/orgAccess";
import { lockWritableRoomTx } from "@/features/datarooms/server/rooms/roomLocks";
import { resolveGroupAllowListReplacement } from "@/features/sharing/server/groups/groupAllowList";
import { ApiError } from "@/lib/api/errors";
import { roomVisibleToActor } from "@/lib/api/roomExclusion";
import { auditGroup, GROUP_ACT } from "@/lib/audit/dataroomAdminAudit";

function parseMemberInput(text: string): {
  emails: string[];
  domains: string[];
  invalidItems: string[];
} {
  const validItems = parseAccessListText(text);
  const { emails, domains } = splitAccessByKind(validItems);

  const rawTokens = text
    .split(/[,;\n\r\t]+/)
    .flatMap((chunk) => chunk.split(/\s+/))
    .flatMap((token) => {
      const trimmedToken = token.trim();

      return trimmedToken ? [trimmedToken] : [];
    });

  const invalidItems = rawTokens.filter(
    (token) => !normalizeAccessEntry(token),
  );

  return { emails, domains, invalidItems };
}

const addMembersByEmailSchema = z.object({
  organizationId: organizationIdSchema,
  groupId: z.string().min(1, "Group ID is required"),
  emails: z.string().min(1, "At least one email is required").max(262144),
});

interface GroupMembersByEmailOptions {
  organizationId: string;
  groupId: string;
  emails: string;
}

export const addGroupMembersByEmail = withActionAuthAndOrg<
  GroupMembersByEmailOptions,
  { added: number; removed: number; skipped: number; errors: string[] }
>(
  async (
    context: OrgActionContext,
    params: GroupMembersByEmailOptions,
  ): Promise<
    ActionOutcome<{
      added: number;
      removed: number;
      skipped: number;
      errors: string[];
    }>
  > => {
    const validated = addMembersByEmailSchema.parse(params);

    // Allow-list saves are admission writes (sharing acts), not metadata.
    if (!isAdmin(context.role)) {
      return {
        success: false,
        error:
          "Managing group membership requires the per-file sharing permission",
      };
    }

    const organizationId = context.organization.id;
    const group = await db.query.ViewerGroup.findFirst({
      columns: {
        id: true,
        name: true,
        dataRoomId: true,
        allowList: true,
        archivedAt: true,
      },
      where: { id: validated.groupId, organizationId },
    });

    if (
      !group ||
      group.archivedAt ||
      (group.dataRoomId &&
        !(await roomVisibleToActor(group.dataRoomId, {
          userId: context.user.id,
          scope: contentScopeForRole(context.role),
        })))
    ) {
      return {
        success: false,
        error: "Group not found or access denied",
      };
    }
    if (group.dataRoomId) {
      const writableError = await dataroomWritableError(
        group.dataRoomId,
        organizationId,
        actionRoomActor(context),
      );
      if (writableError) {
        return { success: false, error: writableError };
      }
    }

    const {
      emails: validEmails,
      domains: validDomains,
      invalidItems,
    } = parseMemberInput(validated.emails);

    if (
      [...validEmails, ...validDomains].some((entry) =>
        isEmailMatched(context.user.email, entry),
      )
    ) {
      return {
        success: false,
        error: "You cannot add yourself to a viewer group",
      };
    }

    // An empty submission clears the list (replace semantics); only reject
    // when the user submitted entries and none of them were valid.
    if (
      validEmails.length === 0 &&
      validDomains.length === 0 &&
      invalidItems.length > 0
    ) {
      return {
        success: false,
        error: `No valid email addresses or domains found. Invalid entries: ${invalidItems.slice(0, 5).join(", ")}${invalidItems.length > 5 ? ` and ${invalidItems.length - 5} more` : ""}`,
      };
    }

    const errors: string[] = [];
    // Locked read-modify-write from the row as of lock time; revoke memberships the new list drops —
    // the gate grants on membership alone, so allow-list-only rewrites would leave them admitted.
    const { added, removed, skipped, listChanged } = await db.transaction(
      async (tx) => {
        // Canonical lock order room→group (see groups.service note).
        if (group.dataRoomId) {
          await lockWritableRoomTx(tx, group.dataRoomId, organizationId);
        }
        const [locked] = await tx
          .select({
            allowList: ViewerGroup.allowList,
            archivedAt: ViewerGroup.archivedAt,
            dataRoomId: ViewerGroup.dataRoomId,
          })
          .from(ViewerGroup)
          .where(
            and(
              eq(ViewerGroup.id, validated.groupId),
              eq(ViewerGroup.organizationId, organizationId),
            ),
          )
          .for("update");
        // Re-check under lock: archived/writable prechecks above are stale
        // by tx time (groupPerms locks the room the same way).
        if (!locked || locked.archivedAt) {
          throw new ApiError({
            code: "bad_request",
            message: "Group not found or access denied",
          });
        }
        const existing = locked.allowList ?? [];
        const replacement = resolveGroupAllowListReplacement({
          existing,
          emails: validEmails,
          domains: validDomains,
        });
        const prevSorted = existing.toSorted().join("\0");
        const nextSorted = replacement.nextAllowList.toSorted().join("\0");

        await tx
          .update(ViewerGroup)
          .set({
            allowList: replacement.nextAllowList,
            enableAllowList: replacement.nextAllowList.length > 0,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(ViewerGroup.id, validated.groupId),
              eq(ViewerGroup.organizationId, organizationId),
            ),
          );

        const memberships = await tx.query.ViewerGroupMembership.findMany({
          columns: { id: true },
          where: { groupId: validated.groupId },
          with: { Viewer: { columns: { email: true } } },
        });
        const revokedIds = memberships
          .filter(
            (m) =>
              !replacement.nextAllowList.some((entry) =>
                isEmailMatched(m.Viewer.email, entry),
              ),
          )
          .map((m) => m.id);
        if (revokedIds.length > 0) {
          await tx
            .delete(ViewerGroupMembership)
            .where(inArray(ViewerGroupMembership.id, revokedIds));
        }

        return {
          added: replacement.added,
          removed: replacement.removed,
          skipped: replacement.skipped,
          listChanged: prevSorted !== nextSorted,
        };
      },
    );

    if (listChanged && group.dataRoomId) {
      auditGroup(
        organizationId,
        context.user,
        { id: group.id, name: group.name, dataRoomId: group.dataRoomId },
        GROUP_ACT.membersUpdated,
      );
    }

    if (invalidItems.length > 0) {
      errors.push(
        ...invalidItems.map((item) => `${item}: Invalid format (skipped)`),
      );
    }

    return {
      success: true,
      data: {
        added,
        removed,
        skipped,
        errors,
      },
    };
  },
  { minRole: "admin" },
);
