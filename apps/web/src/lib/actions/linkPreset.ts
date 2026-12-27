"use server";

import { z } from "zod";

import { and, db, eq, ne } from "@hvelv/db";
import { LinkPreset } from "@hvelv/db/schema";
import { organizationIdSchema } from "@hvelv/shared/lib/ids";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { contentScopeForRole, isAdmin } from "@/features/auth/shared/roles";
import { isCapError } from "@/features/billing/server/assertPlanLimit";
import {
  getLinkPreset as getLinkPresetQuery,
  type LinkPresetDetails,
} from "@/features/content/server/queries/links/linkPreset";
import { getPresetAgreementIssueIds } from "@/features/content/server/queries/links/linkPresets";
import { assertLinkProtectionPermission } from "@/features/links/server/links.service";
import {
  createLinkPresetCore,
  deleteLinkPresetCore,
  updateLinkPresetCore,
} from "@/features/links/server/status/linkPresetCrud";
import {
  createLinkPresetSchema,
  updateLinkPresetSchema,
} from "@/features/links/server/utils/linkSchemas";
import { type LinkWriteFields } from "@/features/links/shared/linkWriteFields";
import { WATERMARK_FONT_FAMILIES } from "@/features/links/shared/utils/linkUtils";
import { fromZodError } from "@/lib/api/errors";
import { isUniqueViolation } from "@/lib/db/pgDriverError";
import {
  deleteStoredWatermarkImage,
  uploadWatermarkImage,
} from "@/lib/utils/watermark/watermarkImageUpload";

interface LinkPresetInput extends LinkWriteFields {
  name: string;
  organizationId: string;
  viewerUploadEnabled?: boolean | undefined;
  // enableEmbed intentionally absent: embedding is a per-link opt-in,
  // never inherited from a preset (form defaults it false).
}
type LinkPresetCreateOptions = LinkPresetInput;

function asFontFamily(
  value: string | undefined,
): (typeof WATERMARK_FONT_FAMILIES)[number] | undefined {
  return value !== undefined &&
    (WATERMARK_FONT_FAMILIES as readonly string[]).includes(value)
    ? (value as (typeof WATERMARK_FONT_FAMILIES)[number])
    : undefined;
}

export const createLinkPreset = withActionAuthAndOrg<
  LinkPresetCreateOptions,
  { id: string; name: string }
>(
  async (
    context: OrgActionContext,
    params: LinkPresetCreateOptions,
  ): Promise<ActionOutcome<{ id: string; name: string }>> => {
    const { organizationId, enableSearch = false, ...input } = params;

    const validationResult = createLinkPresetSchema.safeParse({
      ...input,
      organizationId,
    });

    if (!validationResult.success) {
      const zodErrorResponse = fromZodError(validationResult.error);
      return {
        success: false,
        error: zodErrorResponse.error.message,
      };
    }

    const finalOrganizationId = context.organization.id;

    try {
      assertLinkProtectionPermission(
        { role: context.role },
        validationResult.data,
        "create",
      );
    } catch (error) {
      return {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "You do not have permission to perform this action.",
      };
    }

    const watermarkImage = await uploadWatermarkImage(
      input.watermarkImage,
      finalOrganizationId,
    );

    // Validated data (trimmed/defaulted), not raw params: the schema is
    // the contract — discarding .data let untrimmed values reach the DB.
    const { organizationId: _validatedOrgId, ...validatedInput } =
      validationResult.data;

    // Cap + insert run atomically inside createLinkPresetCore.
    let result: Awaited<ReturnType<typeof createLinkPresetCore>>;
    try {
      result = await createLinkPresetCore(
        finalOrganizationId,
        {
          // Raw first (type-complete), validated overrides win for every
          // schema-covered field; name is required by the core and the
          // requireName schema variant guarantees it post-parse.
          ...input,
          ...validatedInput,
          watermarkFontFamily: asFontFamily(validatedInput.watermarkFontFamily),
          name:
            (validatedInput as { name?: string | undefined }).name ??
            input.name,
          watermarkImage,
          enableSearch,
        },
        {
          userId: context.user.id,
          scope: contentScopeForRole(context.role),
        },
      );
    } catch (error) {
      if (isCapError(error)) {
        if (watermarkImage?.url) {
          await deleteStoredWatermarkImage(
            watermarkImage,
            finalOrganizationId,
          ).catch(() => undefined);
        }
        return { success: false, error: error.message };
      }
      throw error;
    }

    if (!result.ok) {
      if (watermarkImage?.url) {
        await deleteStoredWatermarkImage(
          watermarkImage,
          finalOrganizationId,
        ).catch(() => undefined);
      }
      return {
        success: false,
        error: result.message,
      };
    }

    return {
      success: true,
      data: {
        id: result.data.id,
        name: result.data.name,
      },
      ...(result.warning ? { warning: result.warning } : {}),
    };
  },
  { minRole: "admin" },
);

/** Server action, so the client can call it with the org from session. */
export const getLinkPreset = withActionAuthAndOrg<
  { linkPresetId: string; organizationId: string },
  LinkPresetDetails | null
>(
  async (
    context: OrgActionContext,
    params: { linkPresetId: string; organizationId: string },
  ): Promise<ActionOutcome<LinkPresetDetails | null>> => {
    try {
      const linkPreset = await getLinkPresetQuery({
        linkPresetId: params.linkPresetId,
        organizationId: context.organization.id,
      });
      if (!linkPreset) {
        return { success: true, data: null };
      }
      // Recipient lists are manager-visible: spec/bulk/create flows read
      // presets with lesser permissions, so redact rather than deny.
      const redacted = isAdmin(context.role)
        ? linkPreset
        : {
            ...linkPreset,
            allowList: [] as string[],
            denyList: [] as string[],
            // Flags off too: enabled-but-empty would lock out every
            // recipient when a lesser role applies this preset.
            enableAllowList: false,
            enableDenyList: false,
          };

      return {
        success: true,
        data: redacted,
      };
    } catch {
      return {
        success: false,
        error: "Failed to fetch link preset",
      };
    }
  },
);

const deleteLinkPresetSchema = z.object({
  id: z.string().min(1, "Link preset ID is required"),
  organizationId: organizationIdSchema,
});

interface LinkPresetDeleteOptions {
  id: string;
  organizationId: string;
}

export const deleteLinkPreset = withActionAuthAndOrg<
  LinkPresetDeleteOptions,
  void
>(
  async (
    context: OrgActionContext,
    params: LinkPresetDeleteOptions,
  ): Promise<ActionOutcome<void>> => {
    const { id, organizationId } = params;

    const validationResult = deleteLinkPresetSchema.safeParse({
      id,
      organizationId,
    });

    if (!validationResult.success) {
      const zodErrorResponse = fromZodError(validationResult.error);
      return {
        success: false,
        error: zodErrorResponse.error.message,
      };
    }

    const result = await deleteLinkPresetCore(
      context.organization.id,
      validationResult.data.id,
    );

    if (!result.ok) {
      return {
        success: false,
        error: result.message,
      };
    }

    return {
      success: true,
      data: undefined,
    };
  },
  { minRole: "admin" },
);

interface LinkPresetUpdateOptions extends LinkPresetInput {
  id: string;
}

export const updateLinkPreset = withActionAuthAndOrg<
  LinkPresetUpdateOptions,
  { id: string; name: string }
>(
  async (
    context: OrgActionContext,
    params: LinkPresetUpdateOptions,
  ): Promise<ActionOutcome<{ id: string; name: string }>> => {
    const { organizationId, enableSearch, ...input } = params;

    const validationResult = updateLinkPresetSchema.safeParse({
      ...input,
      organizationId,
    });

    if (!validationResult.success) {
      return {
        success: false,
        error: fromZodError(validationResult.error).error.message,
      };
    }

    const watermarkImage = await uploadWatermarkImage(
      input.watermarkImage,
      context.organization.id,
    );

    const { organizationId: _validatedOrgId, ...validatedInput } =
      validationResult.data;
    const result = await updateLinkPresetCore(
      context.organization.id,
      {
        ...validatedInput,
        watermarkFontFamily: asFontFamily(validatedInput.watermarkFontFamily),
        watermarkImage,
        enableSearch,
      },
      {
        userId: context.user.id,
        scope: contentScopeForRole(context.role),
      },
    );

    if (!result.ok) {
      if (watermarkImage?.url) {
        await deleteStoredWatermarkImage(
          watermarkImage,
          context.organization.id,
        ).catch(() => undefined);
      }
      return {
        success: false,
        error: result.message,
      };
    }

    return {
      success: true,
      data: {
        id: result.data.id,
        name: result.data.name,
      },
      ...(result.warning ? { warning: result.warning } : {}),
    };
  },
  { minRole: "admin" },
);

const setDefaultLinkPresetSchema = z.object({
  id: z.string().min(1, "Link preset ID is required"),
  organizationId: organizationIdSchema,
});

interface DefaultLinkPresetOptions {
  id: string;
  organizationId: string;
}

export const setDefaultLinkPreset = withActionAuthAndOrg<
  DefaultLinkPresetOptions,
  void
>(
  async (
    context: OrgActionContext,
    params: DefaultLinkPresetOptions,
  ): Promise<ActionOutcome<void>> => {
    const { id, organizationId } = params;

    const validationResult = setDefaultLinkPresetSchema.safeParse({
      id,
      organizationId,
    });

    if (!validationResult.success) {
      const zodErrorResponse = fromZodError(validationResult.error);
      return {
        success: false,
        error: zodErrorResponse.error.message,
      };
    }

    const finalOrganizationId = context.organization.id;

    const linkPreset = await db.query.LinkPreset.findFirst({
      where: { id, organizationId: finalOrganizationId },
    });

    if (!linkPreset) {
      return {
        success: false,
        error: "Link preset not found",
      };
    }

    // A defaults-only role must not make a weakened preset the org default:
    // every bulk import inherits it. Mirrors the update diff-gate baseline.
    if (!isAdmin(context.role)) {
      const weakened =
        linkPreset.emailProtected === false ||
        linkPreset.allowDownload === true;
      if (weakened) {
        return {
          success: false,
          error:
            "This preset weakens link protections (email protection off or downloads allowed). Someone with the links:protection permission must set it as default.",
        };
      }
    }

    // Single default is enforced by a partial unique index; concurrent
    // setters lose with a unique violation instead of doubling defaults.
    try {
      await db.transaction(async (tx) => {
        await tx
          .update(LinkPreset)
          .set({ isDefault: false, updatedAt: new Date() })
          .where(
            and(
              eq(LinkPreset.organizationId, finalOrganizationId),
              eq(LinkPreset.isDefault, true),
              ne(LinkPreset.id, id),
            ),
          );

        await tx
          .update(LinkPreset)
          .set({ isDefault: true, updatedAt: new Date() })
          .where(
            and(
              eq(LinkPreset.id, id),
              eq(LinkPreset.organizationId, finalOrganizationId),
            ),
          );
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        return { success: false, error: "Default changed, please retry" };
      }
      throw error;
    }

    return {
      success: true,
      data: undefined,
    };
  },
  { minRole: "admin" },
);

const unsetPresetSchema = z.object({
  id: z.string().min(1, "Link preset ID is required"),
  organizationId: organizationIdSchema,
});

interface UnsetLinkPresetOptions {
  id: string;
  organizationId: string;
}

export const unsetDefaultLinkPreset = withActionAuthAndOrg<
  UnsetLinkPresetOptions,
  void
>(
  async (
    context: OrgActionContext,
    params: UnsetLinkPresetOptions,
  ): Promise<ActionOutcome<void>> => {
    const { id, organizationId } = params;

    const validationResult = unsetPresetSchema.safeParse({
      id,
      organizationId,
    });

    if (!validationResult.success) {
      const zodErrorResponse = fromZodError(validationResult.error);
      return {
        success: false,
        error: zodErrorResponse.error.message,
      };
    }

    const finalOrganizationId = context.organization.id;

    const linkPreset = await db.query.LinkPreset.findFirst({
      where: { id, organizationId: finalOrganizationId },
    });

    if (!linkPreset) {
      return {
        success: false,
        error: "Link preset not found",
      };
    }

    await db
      .update(LinkPreset)
      .set({ isDefault: false, updatedAt: new Date() })
      .where(
        and(
          eq(LinkPreset.id, id),
          eq(LinkPreset.organizationId, finalOrganizationId),
        ),
      );

    return {
      success: true,
      data: undefined,
    };
  },
  { minRole: "admin" },
);

interface AgreementIssuesOptions {
  organizationId: string;
}

/** Preset ids whose agreement requirement points at a missing/inactive doc. */
export const getPresetAgreementIssues = withActionAuthAndOrg<
  AgreementIssuesOptions,
  string[]
>(
  async (context, params): Promise<ActionOutcome<string[]>> => {
    void params;
    return {
      success: true,
      data: await getPresetAgreementIssueIds(context.organization.id),
    };
  },
  { minRole: "admin" },
);
