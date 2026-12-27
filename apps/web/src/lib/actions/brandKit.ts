"use server";

import { z } from "zod";

import { and, asc, count, db, eq, ne } from "@hvelv/db";
import { BrandKit } from "@hvelv/db/schema";
import { nameField } from "@hvelv/shared/api/schemas/v1-writes";
import { organizationIdSchema } from "@hvelv/shared/lib/ids";

import {
  withActionAuthAndOrg,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { featureAllowed } from "@/features/billing/server";
import { revalidateOrgLinkData } from "@/features/links/server/status/cacheTags";
import { fromZodError } from "@/lib/api/errors";
import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { isUniqueViolation } from "@/lib/db/pgDriverError";

const layoutEnum = z.enum(["TABLE", "GALLERY"]);
const appearanceEnum = z.enum(["LIGHT", "DARK", "SYSTEM"]);

const optionalHttpUrl = z
  .union([
    z.literal(""),
    z.null(),
    z
      .string()
      .trim()
      .check(z.url("Enter a valid URL"))
      .refine((v) => /^https?:\/\//i.test(v), "Enter a valid http(s) URL"),
  ])
  .optional();

const optionalImageRef = z
  .string()
  .max(2_097_152, "Image reference is too large")
  .nullable()
  .optional();

const brandKitFieldsSchema = z.object({
  name: nameField({ trim: true, max: 120 }),
  logo: optionalImageRef,
  logoClickUrl: optionalHttpUrl,
  banner: optionalImageRef,
  authTitle: z
    .union([z.literal(""), z.null(), z.string().trim().max(120)])
    .optional(),
  dataroomContentLayout: layoutEnum.default("GALLERY"),
  appearanceMode: appearanceEnum.default("SYSTEM"),
  showBanner: z.boolean().default(true),
  showFolderTree: z.boolean().default(true),
  showLastUpdatedDate: z.boolean().default(true),
  isDefault: z.boolean().optional(),
});

const createSchema = brandKitFieldsSchema.extend({
  organizationId: organizationIdSchema,
});

const updateSchema = brandKitFieldsSchema.partial().extend({
  id: z.string().min(1),
  organizationId: organizationIdSchema,
});

function emptyToNull(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

type BrandKitSummary = {
  id: string;
  name: string;
};

export const createBrandKit = withActionAuthAndOrg<
  z.infer<typeof createSchema>,
  BrandKitSummary
>(
  async (context: OrgActionContext, params) => {
    const parsed = createSchema.safeParse(params);
    if (!parsed.success) {
      const zodErrorResponse = fromZodError(parsed.error);
      return { success: false, error: zodErrorResponse.error.message };
    }

    const organizationId = context.organization.id;
    const data = parsed.data;
    const layoutAllowed = await featureAllowed(organizationId, "datarooms");

    const countRows = await db
      .select({ value: count() })
      .from(BrandKit)
      .where(eq(BrandKit.organizationId, organizationId));
    const existingCount = countRows[0]?.value ?? 0;

    // First kit in an org is always the default (product: multi-kit + one default).
    const makeDefault = data.isDefault === true || existingCount === 0;

    try {
      const [row] = await db.transaction(async (tx) => {
        if (makeDefault) {
          await tx
            .update(BrandKit)
            .set({ isDefault: false, updatedAt: new Date() })
            .where(
              and(
                eq(BrandKit.organizationId, organizationId),
                eq(BrandKit.isDefault, true),
              ),
            );
        }

        return tx
          .insert(BrandKit)
          .values({
            organizationId,
            name: data.name,
            isDefault: makeDefault,
            logo: emptyToNull(data.logo),
            logoClickUrl: emptyToNull(data.logoClickUrl),
            banner: emptyToNull(data.banner),
            authTitle: emptyToNull(data.authTitle),
            dataroomContentLayout: layoutAllowed
              ? data.dataroomContentLayout
              : "GALLERY",
            appearanceMode: data.appearanceMode,
            showBanner: data.showBanner,
            showFolderTree: data.showFolderTree,
            showLastUpdatedDate: data.showLastUpdatedDate,
          })
          .returning({ id: BrandKit.id, name: BrandKit.name });
      });

      if (!row) {
        return { success: false, error: "Failed to create brand kit" };
      }

      revalidateOrgLinkData(organizationId);
      return { success: true, data: row };
    } catch (error) {
      if (isUniqueViolation(error)) {
        return { success: false, error: "Default changed, please retry" };
      }
      throw error;
    }
  },
  { minRole: "admin" },
);

export const updateBrandKit = withActionAuthAndOrg<
  z.infer<typeof updateSchema>,
  BrandKitSummary
>(
  async (context: OrgActionContext, params) => {
    const parsed = updateSchema.safeParse(params);
    if (!parsed.success) {
      const zodErrorResponse = fromZodError(parsed.error);
      return { success: false, error: zodErrorResponse.error.message };
    }

    const organizationId = context.organization.id;
    const { id, organizationId: _ignored, isDefault, ...rest } = parsed.data;

    const existing = await db.query.BrandKit.findFirst({
      where: { id, organizationId },
    });
    if (!existing) {
      return { success: false, error: "Brand kit not found" };
    }

    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (rest.name !== undefined) patch["name"] = rest.name;
    if (rest.logo !== undefined) patch["logo"] = emptyToNull(rest.logo);
    if (rest.logoClickUrl !== undefined)
      patch["logoClickUrl"] = emptyToNull(rest.logoClickUrl);
    if (rest.banner !== undefined) patch["banner"] = emptyToNull(rest.banner);
    if (rest.authTitle !== undefined)
      patch["authTitle"] = emptyToNull(rest.authTitle);
    if (
      rest.dataroomContentLayout !== undefined &&
      (await featureAllowed(organizationId, "datarooms"))
    ) {
      patch["dataroomContentLayout"] = rest.dataroomContentLayout;
    }
    if (rest.appearanceMode !== undefined)
      patch["appearanceMode"] = rest.appearanceMode;
    if (rest.showBanner !== undefined) patch["showBanner"] = rest.showBanner;
    if (rest.showFolderTree !== undefined)
      patch["showFolderTree"] = rest.showFolderTree;
    if (rest.showLastUpdatedDate !== undefined)
      patch["showLastUpdatedDate"] = rest.showLastUpdatedDate;

    try {
      await db.transaction(async (tx) => {
        // Serialize default mutations per org: without it a concurrent
        // delete can leave the org default-less while returning success.
        await advisoryXactLock(tx, `brandkit:default:${organizationId}`);
        if (isDefault === true) {
          await tx
            .update(BrandKit)
            .set({ isDefault: false, updatedAt: new Date() })
            .where(
              and(
                eq(BrandKit.organizationId, organizationId),
                eq(BrandKit.isDefault, true),
                ne(BrandKit.id, id),
              ),
            );
          patch["isDefault"] = true;
        } else if (isDefault === false) {
          patch["isDefault"] = false;
        }

        const updated = await tx
          .update(BrandKit)
          .set(patch)
          .where(
            and(
              eq(BrandKit.id, id),
              eq(BrandKit.organizationId, organizationId),
            ),
          )
          .returning({ id: BrandKit.id });
        if (updated.length === 0) {
          throw new Error("Brand kit not found");
        }
      });
    } catch (error) {
      if (error instanceof Error && error.message === "Brand kit not found") {
        return { success: false, error: "Brand kit not found" };
      }
      if (isUniqueViolation(error)) {
        return { success: false, error: "Default changed, please retry" };
      }
      throw error;
    }

    revalidateOrgLinkData(organizationId);
    return {
      success: true,
      data: {
        id,
        name: (patch["name"] as string | undefined) ?? existing.name,
      },
    };
  },
  { minRole: "admin" },
);

export const deleteBrandKit = withActionAuthAndOrg<
  { id: string; organizationId: string },
  void
>(
  async (context, params) => {
    const organizationId = context.organization.id;
    const existing = await db.query.BrandKit.findFirst({
      where: { id: params.id, organizationId },
    });
    if (!existing) {
      return { success: false, error: "Brand kit not found" };
    }

    await db.transaction(async (tx) => {
      await advisoryXactLock(tx, `brandkit:default:${organizationId}`);
      const [locked] = await tx
        .select({ isDefault: BrandKit.isDefault })
        .from(BrandKit)
        .where(
          and(
            eq(BrandKit.id, params.id),
            eq(BrandKit.organizationId, organizationId),
          ),
        )
        .for("update");
      if (!locked) return;
      await tx
        .delete(BrandKit)
        .where(
          and(
            eq(BrandKit.id, params.id),
            eq(BrandKit.organizationId, organizationId),
          ),
        );

      // Keep an org default when possible so unassigned links still resolve.
      if (locked.isDefault) {
        const [next] = await tx
          .select({ id: BrandKit.id })
          .from(BrandKit)
          .where(eq(BrandKit.organizationId, organizationId))
          .orderBy(asc(BrandKit.createdAt))
          .limit(1);
        if (next) {
          await tx
            .update(BrandKit)
            .set({ isDefault: true, updatedAt: new Date() })
            .where(
              and(
                eq(BrandKit.id, next.id),
                eq(BrandKit.organizationId, organizationId),
              ),
            );
        }
      }
    });

    revalidateOrgLinkData(organizationId);
    return { success: true, data: undefined };
  },
  { minRole: "admin" },
);

export const setDefaultBrandKit = withActionAuthAndOrg<
  { id: string; organizationId: string },
  void
>(
  async (context, params) => {
    const organizationId = context.organization.id;
    const existing = await db.query.BrandKit.findFirst({
      where: { id: params.id, organizationId },
    });
    if (!existing) {
      return { success: false, error: "Brand kit not found" };
    }

    try {
      await db.transaction(async (tx) => {
        await advisoryXactLock(tx, `brandkit:default:${organizationId}`);
        await tx
          .update(BrandKit)
          .set({ isDefault: false, updatedAt: new Date() })
          .where(
            and(
              eq(BrandKit.organizationId, organizationId),
              eq(BrandKit.isDefault, true),
              ne(BrandKit.id, params.id),
            ),
          );
        const updated = await tx
          .update(BrandKit)
          .set({ isDefault: true, updatedAt: new Date() })
          .where(
            and(
              eq(BrandKit.id, params.id),
              eq(BrandKit.organizationId, organizationId),
            ),
          )
          .returning({ id: BrandKit.id });
        if (updated.length === 0) {
          throw new Error("Brand kit not found");
        }
      });
    } catch (error) {
      if (error instanceof Error && error.message === "Brand kit not found") {
        return { success: false, error: "Brand kit not found" };
      }
      if (isUniqueViolation(error)) {
        return { success: false, error: "Default changed, please retry" };
      }
      throw error;
    }

    revalidateOrgLinkData(organizationId);
    return { success: true, data: undefined };
  },
  { minRole: "admin" },
);

export const unsetDefaultBrandKit = withActionAuthAndOrg<
  { id: string; organizationId: string },
  void
>(
  async (context, params) => {
    const organizationId = context.organization.id;
    await db
      .update(BrandKit)
      .set({ isDefault: false, updatedAt: new Date() })
      .where(
        and(
          eq(BrandKit.id, params.id),
          eq(BrandKit.organizationId, organizationId),
        ),
      );
    revalidateOrgLinkData(organizationId);
    return { success: true, data: undefined };
  },
  { minRole: "admin" },
);
