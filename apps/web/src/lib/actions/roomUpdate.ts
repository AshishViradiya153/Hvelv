import "server-only";

import { z } from "zod";

import { db } from "@hvelv/db";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { featureAllowed } from "@/features/billing/server/assertPlanLimit";
import {
  updateDataroomCore,
  type DataroomPatch,
} from "@/features/datarooms/server/rooms/dataroomCrud";
import {
  actionRoomActor,
  dataroomWritableError,
} from "@/features/datarooms/server/rooms/orgAccess";
import { validatePurpose } from "@/features/datarooms/shared/rooms/validatePurpose";
import {
  auditRoomRenamed,
  auditRoomUpdated,
  roomSettingsDiff,
} from "@/lib/audit/dataroomAdminAudit";
import { isCustomDataRoomPurposeType } from "@/lib/constants/orgTypes";
import { defined } from "@/lib/defined";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

import { type RoomUpdateOptions } from "./roomShared";

export const updateRoom = withActionAuthAndOrg<
  RoomUpdateOptions,
  {
    id: string;
    name: string;
  }
>(
  async (
    context: OrgActionContext,
    params: RoomUpdateOptions,
  ): Promise<
    ActionOutcome<{
      id: string;
      name: string;
    }>
  > => {
    const {
      dataRoomId,
      name,
      description,
      enableQA,
      roomOnlyUploads,
      purposeType,
      customPurpose,
    } = params;
    const finalOrganizationId = context.organization.id;
    const writableError = await dataroomWritableError(
      dataRoomId,
      finalOrganizationId,
      actionRoomActor(context),
    );
    if (writableError) {
      return {
        success: false,
        error: writableError,
      };
    }
    const patch: DataroomPatch = {};
    if (name !== undefined) {
      const nameValidation = z.string().trim().min(1).max(255).safeParse(name);
      if (!nameValidation.success) {
        return {
          success: false,
          error: "Name must be between 1 and 255 characters",
        };
      }
      patch.name = nameValidation.data;
    }
    if (description !== undefined) {
      if (description !== null) {
        const descValidation = z.string().max(1000).safeParse(description);
        if (!descValidation.success) {
          return {
            success: false,
            error: "Description must be less than 1000 characters",
          };
        }
      }
      patch.description = description;
    }
    if (enableQA !== undefined) {
      // Asking to enable Q&A without the plan feature is a plan failure, not a no-op.
      if (enableQA) {
        const allowed = await featureAllowed(finalOrganizationId, "qa");
        if (!allowed) {
          return {
            success: false,
            error: "Q&A is not available on this plan. Upgrade to enable it.",
          };
        }
        patch.enableQA = true;
      } else {
        patch.enableQA = false;
      }
    }
    if (roomOnlyUploads !== undefined) {
      patch.roomOnlyUploads = roomOnlyUploads;
    }
    if (purposeType !== undefined || customPurpose !== undefined) {
      const existing = await db.query.dataRoom.findFirst({
        where: { id: dataRoomId, organizationId: finalOrganizationId },
        columns: { purposeType: true, customPurpose: true },
      });
      if (!existing) {
        return { success: false, error: "Data room not found" };
      }
      const finalPurposeType =
        purposeType !== undefined ? purposeType : existing.purposeType;
      const finalCustomPurpose =
        customPurpose !== undefined ? customPurpose : existing.customPurpose;
      const translate = await serverMsgTranslator();
      const purposeError = validatePurpose(
        undefined,
        finalPurposeType,
        finalCustomPurpose,
      );
      if (purposeError) {
        return { success: false, error: translate(purposeError) };
      }
      if (purposeType !== undefined) {
        patch.purposeType = purposeType ? purposeType.trim() : null;
      }
      if (customPurpose !== undefined) {
        const needsCustom =
          Boolean(finalPurposeType) &&
          isCustomDataRoomPurposeType(defined(finalPurposeType).trim());
        patch.customPurpose = needsCustom
          ? (customPurpose?.trim() ?? null)
          : null;
      } else if (
        purposeType !== undefined &&
        Boolean(finalPurposeType) &&
        !isCustomDataRoomPurposeType(defined(finalPurposeType).trim())
      ) {
        patch.customPurpose = null;
      }
    }
    const result = await updateDataroomCore({
      organizationId: finalOrganizationId,
      id: dataRoomId,
      patch,
      // updateRoom never sends is_archived, so the admin flag is irrelevant.
      seesAll: true,
      qaFeatureAllowed: patch.enableQA === true,
      userId: context.user.id,
    });
    if (!result.ok) {
      switch (result.error) {
        case "conflict":
          return {
            success: false,
            error: "A data room with this name already exists",
          };
        case "archived":
          return {
            success: false,
            error: "This data room is archived and cannot be modified",
          };
        case "not_found":
          return {
            success: false,
            error: "Data room not found",
          };
        case "dataroom_not_found":
        case "document_not_found":
        case "failed":
        case "folder_not_found":
        case "forbidden":
        case "noop":
        default:
          return {
            success: false,
            error: "Failed to update data room",
          };
      }
    }
    const { dataRoom: updatedDataroom, previous } = result.data;
    enqueueWebhooks(finalOrganizationId, result.data.dispatch);
    const renamed =
      name !== undefined && previous.name !== updatedDataroom.name;
    const settingsChanges = roomSettingsDiff(previous, updatedDataroom);
    if (renamed && Object.keys(settingsChanges).length > 0) {
      // One mutation, one row: rename rides in UPDATED metadata.
      auditRoomUpdated({
        organizationId: finalOrganizationId,
        dataRoomId: updatedDataroom.id,
        user: context.user,
        dataroom: { id: updatedDataroom.id, name: updatedDataroom.name },
        changes: settingsChanges,
        previousName: previous.name,
      });
    } else if (renamed) {
      auditRoomRenamed({
        organizationId: finalOrganizationId,
        dataRoomId: updatedDataroom.id,
        user: context.user,
        dataroom: { id: updatedDataroom.id, name: updatedDataroom.name },
        previousName: previous.name,
      });
    } else {
      auditRoomUpdated({
        organizationId: finalOrganizationId,
        dataRoomId: updatedDataroom.id,
        user: context.user,
        dataroom: { id: updatedDataroom.id, name: updatedDataroom.name },
        changes: settingsChanges,
      });
    }
    return {
      success: true,
      data: {
        id: updatedDataroom.id,
        name: updatedDataroom.name,
      },
    };
  },
  { minRole: "member" },
);
