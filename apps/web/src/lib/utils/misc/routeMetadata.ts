import type { Metadata } from "next";

import { PUBLIC_APP_URL } from "@hvelv/shared/lib/brand";
import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { routeMetadataMessages as m } from "@/lib/i18n/routeMetadataMessages";

import { constructMetadata } from "./metadata";

type RouteMetaOptions = {
  orgName?: string | undefined;
  roomName?: string | undefined;
};

interface RouteMetadata {
  title: (t: MsgTr, segments: string[], options?: RouteMetaOptions) => string;
  description: (
    t: MsgTr,
    segments: string[],
    options?: RouteMetaOptions,
  ) => string;
  noIndex?: boolean | undefined;
}

function orgName(_segments: string[], options?: RouteMetaOptions): string {
  const resolved = options?.orgName?.trim();
  if (resolved) return resolved;
  return "Hvelv";
}

function roomLabel(options?: RouteMetaOptions): string {
  return options?.roomName?.trim() || "Data Room";
}

const ROUTE_METADATA_MAP: Record<string, RouteMetadata> = {
  "/": {
    title: (t) => t(m.rootDashboardTitle),
    description: (t) => t(m.rootDashboardDescription),
  },
  "/organizations": {
    title: (t) => t(m.organizationsTitle),
    description: (t) => t(m.organizationsDescription),
  },
  "/welcome": {
    title: (t) => t(m.welcomeTitle),
    description: (t) => t(m.welcomeDescription),
    noIndex: true,
  },
  "/welcome/onboarding": {
    title: (t) => t(m.welcomeOnboardingTitle),
    description: (t) => t(m.onboardingDescription),
    noIndex: true,
  },

  "organization/[slug]": {
    title: (t, segments, options) =>
      t(m.documentsTitle, { org: orgName(segments, options) }),
    description: (t, segments, options) =>
      t(m.documentsDescription, { org: orgName(segments, options) }),
  },
  "organization/[slug]/agreements": {
    title: (t, segments, options) =>
      t(m.agreementsTitle, { org: orgName(segments, options) }),
    description: (t, segments, options) =>
      t(m.agreementsDescription, { org: orgName(segments, options) }),
  },
  "organization/[slug]/datarooms": {
    title: (t, segments, options) =>
      t(m.dataroomsTitle, { org: orgName(segments, options) }),
    description: (t, segments, options) =>
      t(m.dataroomsDescription, { org: orgName(segments, options) }),
  },
  "organization/[slug]/deleted": {
    title: (t, segments, options) =>
      t(m.deletedTitle, { org: orgName(segments, options) }),
    description: (t, segments, options) =>
      t(m.deletedDescription, { org: orgName(segments, options) }),
    noIndex: true,
  },
  "organization/[slug]/personal": {
    title: (t, segments, options) =>
      t(m.documentsTitle, { org: orgName(segments, options) }),
    description: (t, segments, options) =>
      t(m.documentsDescription, { org: orgName(segments, options) }),
  },
  "organization/[slug]/personal/folders/[id]": {
    title: (t, segments, options) =>
      t(m.documentsTitle, { org: orgName(segments, options) }),
    description: (t, segments, options) =>
      t(m.documentsDescription, { org: orgName(segments, options) }),
  },
  "organization/[slug]/personal/downloads": {
    title: (t, segments, options) =>
      t(m.documentsTitle, { org: orgName(segments, options) }),
    description: (t, segments, options) =>
      t(m.documentsDescription, { org: orgName(segments, options) }),
    noIndex: true,
  },
  "organization/[slug]/personal/trash": {
    title: (t, segments, options) =>
      t(m.deletedTitle, { org: orgName(segments, options) }),
    description: (t, segments, options) =>
      t(m.deletedDescription, { org: orgName(segments, options) }),
    noIndex: true,
  },
  "organization/[slug]/personal/trash/folders/[id]": {
    title: (t, segments, options) =>
      t(m.deletedTitle, { org: orgName(segments, options) }),
    description: (t, segments, options) =>
      t(m.deletedDescription, { org: orgName(segments, options) }),
    noIndex: true,
  },
  "organization/[slug]/contacts": {
    title: (t, segments, options) =>
      t(m.contactsTitle, { org: orgName(segments, options) }),
    description: (t, segments, options) =>
      t(m.contactsDescription, { org: orgName(segments, options) }),
  },
  "organization/[slug]/file-requests": {
    title: (t, segments, options) =>
      t(m.fileRequestsTitle, { org: orgName(segments, options) }),
    description: (t, segments, options) =>
      t(m.fileRequestsDescription, { org: orgName(segments, options) }),
  },
  "organization/[slug]/notifications": {
    title: (t, segments, options) =>
      t(m.notificationsTitle, { org: orgName(segments, options) }),
    description: (t, segments, options) =>
      t(m.notificationsDescription, { org: orgName(segments, options) }),
  },
  "organization/[slug]/settings": {
    title: (t) => t(m.settingsGeneralTitle),
    description: (t) => t(m.settingsGeneralDescription),
  },
  "organization/[slug]/settings/members": {
    title: (t) => t(m.settingsMembersTitle),
    description: (t) => t(m.settingsMembersDescription),
  },
  "organization/[slug]/settings/billing": {
    title: (t) => t(m.settingsBillingTitle),
    description: (t) => t(m.settingsBillingDescription),
  },
  "organization/[slug]/settings/domain": {
    title: (t) => t(m.settingsDomainTitle),
    description: (t) => t(m.settingsDomainDescription),
  },
  "organization/[slug]/settings/linkpreset": {
    title: (t) => t(m.settingsLinkPresetsTitle),
    description: (t) => t(m.linkPresetsDescription),
  },
  "organization/[slug]/settings/linkpreset/new": {
    title: (t) => t(m.settingsNewLinkPresetTitle),
    description: (t) => t(m.newPresetDescription),
    noIndex: true,
  },
  "organization/[slug]/settings/linkpreset/[id]/edit": {
    title: (t) => t(m.settingsEditLinkPresetTitle),
    description: (t) => t(m.editPresetDescription),
    noIndex: true,
  },
  "organization/[slug]/settings/tags": {
    title: (t) => t(m.settingsTagsTitle),
    description: (t) => t(m.settingsTagsDescription),
  },
  "organization/[slug]/settings/dataroom-new-files": {
    title: (t) => t(m.newFilesTitle),
    description: (t, segments, options) =>
      t(m.settingsNewFilesDescription, {
        org: orgName(segments, options),
      }),
  },
  "organization/[slug]/settings/watermark": {
    title: (t) => t(m.settingsWatermarkTitle),
    description: (t) => t(m.watermarkDescription),
  },
  "organization/[slug]/settings/storage": {
    title: (t) => t(m.settingsStorageTitle),
    description: (t) => t(m.settingsStorageDescription),
  },
  "organization/[slug]/settings/developers/api-keys": {
    title: (t) => t(m.apiKeysTitle),
    description: (t) => t(m.settingsApiKeysDescription),
  },
  "organization/[slug]/settings/developers/webhooks": {
    title: (t) => t(m.settingsWebhooksTitle),
    description: (t) => t(m.settingsWebhooksDescription),
  },
  "organization/[slug]/settings/developers/webhooks/new": {
    title: (t) => t(m.settingsNewWebhookTitle),
    description: (t) => t(m.newWebhookDescription),
    noIndex: true,
  },
  "organization/[slug]/settings/developers/webhooks/[id]/edit": {
    title: (t) => t(m.settingsEditWebhookTitle),
    description: (t) => t(m.editWebhookDescription),
    noIndex: true,
  },
  "account/profile": {
    title: (t) => t(m.profileTitle, { org: "Account" }),
    description: (t) => t(m.profileDescription, { org: "Account" }),
    noIndex: true,
  },
  "account/experience": {
    title: (t) => t(m.experienceTitle, { org: "Account" }),
    description: (t) => t(m.experienceDescription, { org: "Account" }),
    noIndex: true,
  },
  "account/passkeys": {
    title: (t) => t(m.passkeysTitle, { org: "Account" }),
    description: (t) => t(m.passkeysDescription, { org: "Account" }),
    noIndex: true,
  },
  "account/security": {
    title: (t) => t(m.securityTitle, { org: "Account" }),
    description: (t) => t(m.securityDescription, { org: "Account" }),
    noIndex: true,
  },
  "account/security/two-factor/setup": {
    title: (t) => t(m.twoFactorSetupTitle, { org: "Account" }),
    description: (t) => t(m.twoFactorSetupDescription, { org: "Account" }),
    noIndex: true,
  },

  "organization/[slug]/[id]": {
    title: (t, segments, options) =>
      t(m.documentTitle, { org: orgName(segments, options) }),
    description: (t, segments, options) =>
      t(m.documentDescription, { org: orgName(segments, options) }),
  },

  "organization/[slug]/folders/[id]": {
    title: (t, segments, options) =>
      t(m.documentsTitle, { org: orgName(segments, options) }),
    description: (t, segments, options) =>
      t(m.documentsDescription, { org: orgName(segments, options) }),
  },
  "organization/[slug]/deleted/folders/[id]": {
    title: (t, segments, options) =>
      t(m.deletedTitle, { org: orgName(segments, options) }),
    description: (t, segments, options) =>
      t(m.deletedDescription, { org: orgName(segments, options) }),
  },
  "organization/[slug]/datarooms/[id]/documents/[id]": {
    title: (t, segments, options) =>
      t(m.documentTitle, { org: orgName(segments, options) }),
    description: (t, segments, options) =>
      t(m.documentDescription, { org: orgName(segments, options) }),
  },

  "organization/[slug]/datarooms/[id]/folders/[id]": {
    title: (t, _segments, options) =>
      t(m.dataroomContentTitle, { room: roomLabel(options) }),
    description: (t, segments, options) =>
      t(m.dataroomContentDescription, { org: orgName(segments, options) }),
  },
  "organization/[slug]/datarooms/[id]/deleted/folders/[id]": {
    title: (t, _segments, options) =>
      t(m.dataroomTrashTitle, { room: roomLabel(options) }),
    description: (t, segments, options) =>
      t(m.dataroomTrashDescription, { org: orgName(segments, options) }),
  },
  "organization/[slug]/datarooms/[id]": {
    title: (t, _segments, options) =>
      t(m.dataroomContentTitle, { room: roomLabel(options) }),
    description: (t, segments, options) =>
      t(m.dataroomContentDescription, { org: orgName(segments, options) }),
  },
  "organization/[slug]/datarooms/[id]/deleted": {
    title: (t, _segments, options) =>
      t(m.dataroomTrashTitle, { room: roomLabel(options) }),
    description: (t, segments, options) =>
      t(m.dataroomTrashDescription, { org: orgName(segments, options) }),
  },
  "organization/[slug]/datarooms/[id]/analytics": {
    title: (t, _segments, options) =>
      t(m.dataroomAnalyticsTitle, { room: roomLabel(options) }),
    description: (t, segments, options) =>
      t(m.roomAnalyticsDescription, { org: orgName(segments, options) }),
  },
  "organization/[slug]/datarooms/[id]/audit-log": {
    title: (t, _segments, options) =>
      t(m.dataroomAuditLogTitle, { room: roomLabel(options) }),
    description: (t, segments, options) =>
      t(m.dataroomAuditLogDescription, { org: orgName(segments, options) }),
  },
  "organization/[slug]/datarooms/[id]/tasks": {
    title: (t, _segments, options) =>
      t(m.dataroomTasksTitle, { room: roomLabel(options) }),
    description: (t, segments, options) =>
      t(m.dataroomTasksDescription, { org: orgName(segments, options) }),
  },
  "organization/[slug]/datarooms/[id]/qa": {
    title: (t, _segments, options) =>
      t(m.dataroomQaTitle, { room: roomLabel(options) }),
    description: (t, segments, options) =>
      t(m.dataroomQaDescription, { org: orgName(segments, options) }),
  },
  "organization/[slug]/datarooms/[id]/settings": {
    title: (t, _segments, options) =>
      t(m.dataroomSettingsTitle, { room: roomLabel(options) }),
    description: (t, segments, options) =>
      t(m.dataroomSettingsDescription, { org: orgName(segments, options) }),
  },
  "organization/[slug]/datarooms/[id]/links-permissions": {
    title: (t, _segments, options) =>
      t(m.roomLinksPermissionsTitle, { room: roomLabel(options) }),
    description: (t, segments, options) =>
      t(m.roomLinksPermsDescription, {
        org: orgName(segments, options),
      }),
  },
  "organization/[slug]/datarooms/[id]/groups": {
    title: (t, _segments, options) =>
      t(m.dataroomGroupsTitle, { room: roomLabel(options) }),
    description: (t, segments, options) =>
      t(m.dataroomGroupsDescription, { org: orgName(segments, options) }),
  },
  "organization/[slug]/datarooms/[id]/groups/[groupId]": {
    title: (t, _segments, options) =>
      t(m.dataroomGroupTitle, { room: roomLabel(options) }),
    description: (t, segments, options) =>
      t(m.dataroomGroupDescription, { org: orgName(segments, options) }),
  },

  "view/[linkId]": {
    title: (t) => t(m.viewDocumentTitle),
    description: (t) => t(m.viewDocumentDescription),
  },

  "log-in": {
    title: (t) => t(m.authLogInTitle),
    description: (t) => t(m.authLogInDescription),
    noIndex: true,
  },
  "sign-up": {
    title: (t) => t(m.authSignUpTitle),
    description: (t) => t(m.authSignUpDescription),
    noIndex: true,
  },
  "forgot-password": {
    title: (t) => t(m.authForgotPasswordTitle),
    description: (t) => t(m.forgotPasswordDescription),
    noIndex: true,
  },
  "reset-password": {
    title: (t) => t(m.authResetPasswordTitle),
    description: (t) => t(m.resetPasswordDescription),
    noIndex: true,
  },
  "log-in/two-factor": {
    title: (t) => t(m.authTwoFactorTitle),
    description: (t) => t(m.authTwoFactorDescription),
    noIndex: true,
  },
  "reset-password/verify": {
    title: (t) => t(m.resetVerifyTitle),
    description: (t) => t(m.authResetVerifyDescription),
    noIndex: true,
  },
};

const formatSlug = (slug: string | undefined): string => {
  if (!slug) return "";
  return slug
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
};

const STATIC_ROUTE_SEGMENTS = new Set([
  "organization",
  "organizations",
  "datarooms",
  "dataroom",
  "settings",
  "account",
  "agreements",
  "dashboard",
  "deleted",
  "personal",
  "contacts",
  "file-requests",
  "notifications",
  "view",
  "welcome",
  "auth",
  "log-in",
  "sign-up",
  "forgot-password",
  "reset-password",
  "magic-link",
  "verify-email",
  "verify",
  "api",
  "members",
  "domain",
  "linkpreset",
  "tags",
  "watermark",
  "profile",
  "experience",
  "dataroom-new-files",
  "analytics",
  "audit-log",
  "groups",
  "links-permissions",
  "new",
  "edit",
  "id",
  "slug",
]);

function getRoutePattern(
  pathname: string,
  params: Record<string, string | string[] | undefined> = {},
): string {
  const segments = pathname.split("/").filter(Boolean);

  const paramValues = new Set<string>();
  Object.values(params).forEach((value) => {
    if (typeof value === "string") {
      paramValues.add(value);
    } else if (Array.isArray(value)) {
      value.forEach((v) => paramValues.add(v));
    }
  });

  const pattern = segments
    .map((segment, index) => {
      if (paramValues.has(segment)) {
        const prevSegment = index > 0 ? segments[index - 1] : "";
        const nextSegment =
          index < segments.length - 1 ? segments[index + 1] : "";

        if (prevSegment === "datarooms") return "[id]";
        if (prevSegment === "groups") return "[groupId]";
        if (prevSegment === "linkpreset") return "[id]";
        if (prevSegment === "organization" && index === 1) return "[slug]";
        if (prevSegment === "organization" && index === 2) return "[id]";
        if (prevSegment === "view") return "[linkId]";
        if (nextSegment === "edit") return "[id]";
        if (nextSegment === "analytics") return "[id]";
        if (nextSegment === "settings") return "[id]";
        if (nextSegment === "groups") return "[id]";
        if (nextSegment === "links-permissions") return "[id]";

        return "[id]";
      }

      const isDynamicById =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          segment,
        ) ||
        /^[a-z0-9]{25}$/i.test(segment) ||
        (segment.length > 20 && /^[a-z0-9]+$/i.test(segment));

      if (isDynamicById) {
        const prevSegment = index > 0 ? segments[index - 1] : "";
        const nextSegment =
          index < segments.length - 1 ? segments[index + 1] : "";

        if (prevSegment === "datarooms") return "[id]";
        if (prevSegment === "groups") return "[groupId]";
        if (prevSegment === "linkpreset") return "[id]";
        if (prevSegment === "organization" && index === 2) return "[id]";
        if (prevSegment === "view") return "[linkId]";
        if (nextSegment === "edit") return "[id]";
        if (nextSegment === "analytics") return "[id]";
        if (nextSegment === "settings") return "[id]";
        if (nextSegment === "groups") return "[id]";
        if (nextSegment === "links-permissions") return "[id]";

        return "[id]";
      }

      if (
        index === 1 &&
        segments[0] === "organization" &&
        !STATIC_ROUTE_SEGMENTS.has(segment)
      ) {
        return "[slug]";
      }
      if (
        index === 2 &&
        segments[0] === "organization" &&
        !STATIC_ROUTE_SEGMENTS.has(segment)
      ) {
        return "[id]";
      }
      return segment;
    })
    .join("/");

  return pattern;
}

export function buildRouteMetadata(
  t: MsgTr,
  pathname: string,
  params: Record<string, string | string[] | undefined> = {},
  options?: RouteMetaOptions,
): Metadata {
  const baseUrl = PUBLIC_APP_URL;
  const fullUrl = `${baseUrl}${pathname}`;

  const routePattern = getRoutePattern(pathname, params);

  const config = ROUTE_METADATA_MAP[routePattern];

  if (!config) {
    const segments = pathname.split("/").filter(Boolean);
    const lastSegment = segments[segments.length - 1];
    const title = lastSegment
      ? formatSlug(lastSegment)
      : t(m.fallbackDashboardTitle);
    const section = title.toLowerCase();
    const description = t(m.fallbackDescription, { section });

    return constructMetadata({
      title,
      description,
      url: fullUrl,
      // Unknown routes are product/dashboard surfaces by construction:
      // never index a slug-derived title.
      noIndex: true,
    });
  }

  const segments = pathname.split("/").filter(Boolean);

  const title = config.title(t, segments, options);
  const description = config.description(t, segments, options);

  return constructMetadata({
    title,
    description,
    url: fullUrl,
    noIndex: config.noIndex,
  });
}
