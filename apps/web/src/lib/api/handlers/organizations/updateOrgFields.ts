import "server-only";

import { db, eq, ilike, ne, type DbOrTx, type MemberRole } from "@hvelv/db";
import { Organization } from "@hvelv/db/schema";
import { updateOrganizationSchema } from "@hvelv/shared/api/schemas/v1-writes";
import { escapeLikePattern } from "@hvelv/shared/lib/escapeLike";

import { invalidateOrgMembers } from "@/features/auth/server/session/gateway/membershipCache";
import { isAdmin } from "@/features/auth/shared/roles";
import { invalidateOrgRefs } from "@/features/content/server/queries/org/listOrganizationsForUser";
import { revalidateOrgLinkData } from "@/features/links/server/status/cacheTags";
import { ApiError } from "@/lib/api/errors";
import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { isUniqueViolation } from "@/lib/db/pgDriverError";
import { andAll } from "@/lib/db/sqlPredicates";
import { isValidIanaTz, normalizeTimeZone } from "@/lib/localization/tz";
import { isHostedImageUrl } from "@/lib/storage/hostedImageUrl";
import { deleteImage } from "@/lib/storage/imageStore";
import { isReservedSlug } from "@/lib/utils/text/slug";

export async function updateOrganizationFields(args: {
  organizationId: string;
  role: MemberRole;
  actorUserId?: string | undefined;
  actorApiKeyId?: string | null | undefined;
  body: Record<string, unknown>;
}) {
  const data = updateOrganizationSchema.parse(args.body);
  const present = Object.keys(data).filter(
    (key) => data[key as keyof typeof data] !== undefined,
  );
  if (present.length === 0) {
    throw new ApiError({
      code: "bad_request",
      message: "At least one field is required",
    });
  }
  if (!isAdmin(args.role)) {
    throw new ApiError({
      code: "forbidden",
      message: "You do not have permission to update organization settings",
      details: present.map((field) => ({
        path: field,
        code: "forbidden",
        message: "Requires the Admin role",
      })),
    });
  }

  if (
    data.timezone != null &&
    data.timezone.trim() !== "" &&
    !isValidIanaTz(data.timezone.trim())
  ) {
    throw new ApiError({
      code: "bad_request",
      message: "Timezone must be a valid IANA timezone",
    });
  }
  const slug = data.slug?.trim() ?? undefined;
  if (slug !== undefined && isReservedSlug(slug)) {
    throw new ApiError({
      code: "bad_request",
      message: "This slug is reserved",
    });
  }

  if (slug) {
    const conflicting = await db.query.Organization.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            ilike(t.slug, escapeLikePattern(slug)),
            ne(t.id, args.organizationId),
          ),
      },
    });
    if (conflicting) {
      throw new ApiError({
        code: "conflict",
        message: "An organization with this slug already exists",
      });
    }
  }

  const assertHttpUrl = (value: string, field: string) => {
    try {
      const parsed = new URL(value);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new Error("protocol");
      }
    } catch {
      throw new ApiError({
        code: "bad_request",
        message: `Invalid URL for ${field}`,
      });
    }
  };
  if (data.brandUrl != null && data.brandUrl.trim() !== "") {
    assertHttpUrl(data.brandUrl.trim(), "brandUrl");
  }
  if (data.socialLinks) {
    for (const [key, value] of Object.entries(data.socialLinks)) {
      if (value && value.trim() !== "") {
        assertHttpUrl(value.trim(), `socialLinks.${key}`);
      }
    }
  }

  if (data.name) {
    const conflicting = await db.query.Organization.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            ilike(t.name, escapeLikePattern(data.name ?? "")),
            ne(t.id, args.organizationId),
          ),
      },
    });
    if (conflicting) {
      throw new ApiError({
        code: "conflict",
        message: "An organization with this name already exists",
      });
    }
  }

  let previousSlug: string | null = null;
  let previousLogo: string | null = null;
  if (slug || data.logo !== undefined) {
    const previous = await db.query.Organization.findFirst({
      columns: { slug: true, logo: true },
      where: { id: args.organizationId },
    });
    if (slug) previousSlug = previous?.slug ?? null;
    if (data.logo !== undefined) previousLogo = previous?.logo ?? null;
  }

  if (data.logo != null && data.logo.trim() !== "") {
    const logo = data.logo.trim();
    let isHttps: boolean;
    try {
      isHttps = new URL(logo).protocol === "https:";
    } catch {
      isHttps = false;
    }
    if (!isHostedImageUrl(logo) && !isHttps) {
      throw new ApiError({
        code: "bad_request",
        message: "Logo URL must be an uploaded image or an https URL",
      });
    }
  }

  const cleanSocialLinks =
    data.socialLinks !== undefined
      ? Object.fromEntries(
          Object.entries(data.socialLinks ?? {}).filter(
            ([, v]) => typeof v === "string" && v.trim().length > 0,
          ),
        )
      : undefined;

  const updateOrg = async (client: DbOrTx) => {
    let mergedMetadata: string | undefined;
    if (data.twoFactorRequired !== undefined) {
      const [current] = await client
        .select({ metadata: Organization.metadata })
        .from(Organization)
        .where(eq(Organization.id, args.organizationId))
        .limit(1)
        .for("update");
      let parsed: Record<string, unknown> = {};
      try {
        const raw: unknown = current?.metadata
          ? JSON.parse(current.metadata)
          : {};
        if (raw && typeof raw === "object" && !Array.isArray(raw)) {
          parsed = raw as Record<string, unknown>;
        }
      } catch {
        parsed = {};
      }
      parsed["twoFactorRequired"] = data.twoFactorRequired;
      mergedMetadata = JSON.stringify(parsed);
    }
    return client
      .update(Organization)
      .set({
        ...(data.name !== undefined && { name: data.name }),
        ...(slug !== undefined && { slug }),
        ...(data.logo !== undefined && {
          logo:
            data.logo == null || data.logo.trim() === ""
              ? null
              : data.logo.trim(),
        }),
        ...(data.description !== undefined && {
          description:
            data.description?.trim() === ""
              ? null
              : (data.description?.trim() ?? null),
        }),
        ...(data.brandUrl !== undefined && {
          brandUrl:
            data.brandUrl == null || data.brandUrl.trim() === ""
              ? null
              : data.brandUrl.trim(),
        }),
        ...(cleanSocialLinks !== undefined && {
          socialLinks: cleanSocialLinks,
        }),
        ...(data.timezone !== undefined && {
          timezone:
            data.timezone == null || data.timezone.trim() === ""
              ? null
              : (normalizeTimeZone(data.timezone) ?? null),
        }),
        ...(mergedMetadata !== undefined && { metadata: mergedMetadata }),
      })
      .where(eq(Organization.id, args.organizationId))
      .returning({
        id: Organization.id,
        name: Organization.name,
        slug: Organization.slug,
        logo: Organization.logo,
        description: Organization.description,
        brandUrl: Organization.brandUrl,
        socialLinks: Organization.socialLinks,
        timezone: Organization.timezone,
        metadata: Organization.metadata,
        createdAt: Organization.createdAt,
      });
  };

  let organization;
  try {
    [organization] = await db.transaction(async (tx) => {
      await advisoryXactLock(tx, `assign-role:${args.organizationId}`);
      return updateOrg(tx);
    });
  } catch (error) {
    if (slug !== undefined && isUniqueViolation(error)) {
      throw new ApiError({
        code: "conflict",
        message: "An organization with this slug already exists",
      });
    }
    throw error;
  }

  if (previousLogo && previousLogo !== organization?.logo) {
    void deleteImage(previousLogo).catch((error: unknown) =>
      console.error("Failed to delete old org logo", error),
    );
  }
  if (previousSlug && previousSlug !== organization?.slug) {
    revalidateOrgLinkData(args.organizationId);
  }
  if (args.actorUserId) await invalidateOrgRefs(args.actorUserId);
  const members = await db.query.Member.findMany({
    columns: { userId: true },
    where: { organizationId: args.organizationId },
  });
  await invalidateOrgMembers({
    userIds: members.map((member) => member.userId),
    organizationId: args.organizationId,
  });
  return organization;
}
