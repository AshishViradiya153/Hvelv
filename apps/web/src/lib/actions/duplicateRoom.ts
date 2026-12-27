"use server";

import { z } from "zod";

import { db } from "@hvelv/db";
import { nameField } from "@hvelv/shared/api/schemas/v1-writes";
import { organizationIdSchema } from "@hvelv/shared/lib/ids";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import { featureAllowed } from "@/features/billing/server/assertPlanLimit";
import {
  duplicateRoomCore,
  type DuplicateInclude,
} from "@/features/datarooms/server/rooms/duplicateRoomMain";
import {
  actionRoomActor,
  dataroomWritableError,
} from "@/features/datarooms/server/rooms/orgAccess";
import { fromZodError } from "@/lib/api/errors";
import { auditRoomFromTemplate } from "@/lib/audit/dataroomAdminAudit";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

const includeSchema = z.object({
  structure: z.boolean(),
  documents: z.boolean(),
  settings: z.boolean(),
  groups: z.boolean(),
  links: z.boolean(),
  qaEnabled: z.boolean(),
  tasks: z.boolean(),
});

const duplicateRoomSchema = z.object({
  sourceDataRoomId: z.string().min(1),
  name: nameField(),
  include: includeSchema,
  organizationId: organizationIdSchema,
});

interface DuplicateRoomOptions {
  sourceDataRoomId: string;
  name: string;
  include: DuplicateInclude;
  organizationId: string;
  idempotencyKey?: string | undefined;
}

type CopiedRoom = {
  id: string;
  name: string;
};

export const duplicateDataroom = withActionAuthAndOrg<
  DuplicateRoomOptions,
  CopiedRoom
>(
  async (
    context: OrgActionContext,
    params: DuplicateRoomOptions,
  ): Promise<ActionOutcome<CopiedRoom>> => {
    const parsed = duplicateRoomSchema.safeParse(params);
    if (!parsed.success) {
      const zodErrorResponse = fromZodError(parsed.error);
      return { success: false, error: zodErrorResponse.error.message };
    }

    const { sourceDataRoomId, name, include } = parsed.data;
    const organizationId = context.organization.id;
    if (!(await featureAllowed(organizationId, "duplicateDataroom"))) {
      return {
        success: false,
        error: "Duplicate dataroom requires Advanced",
      };
    }

    const accessError = await dataroomWritableError(
      sourceDataRoomId,
      organizationId,
      actionRoomActor(context),
    );
    if (accessError) {
      return { success: false, error: accessError };
    }

    // Dataroom cap + name-claim run atomically inside duplicateRoomCore.
    const sourceRoom = await db.query.dataRoom.findFirst({
      columns: { id: true, name: true },
      where: { id: sourceDataRoomId, organizationId },
    });

    const result = await duplicateRoomCore({
      organizationId,
      sourceDataRoomId,
      name: name.trim(),
      userId: context.user.id,
      include,
      scope: contentScopeForRole(context.role),
    });

    if (!result.ok) {
      return { success: false, error: result.error };
    }

    enqueueWebhooks(organizationId, result.dispatch);

    auditRoomFromTemplate({
      organizationId,
      dataRoomId: result.id,
      user: context.user,
      dataroom: { id: result.id, name: result.name },
      source: {
        id: sourceDataRoomId,
        name: sourceRoom?.name ?? sourceDataRoomId,
      },
    });

    return {
      success: true,
      data: {
        id: result.id,
        name: result.name,
      },
    };
  },
  { minRole: "member" },
);
