"use client";

import type { Link } from "@/features/links/hooks/useLinks";
import { tagsCatalogStore } from "@/features/tags";
import { watermarksCatalogStore } from "@/features/viewer";

export function reconcileLinkCatalogs(organizationSlug: string): void {
  tagsCatalogStore.scheduleReconcile(organizationSlug);
  watermarksCatalogStore.scheduleReconcile(organizationSlug);
}

export function buildInviteLinkItem(args: {
  id: string;
  name: string | null;
  linkType: string;
  documentId?: string | null | undefined;
  dataRoomId?: string | null | undefined;
  key?: string | null | undefined;
  domainSlug?: string | null | undefined;
}): Link {
  return {
    id: args.id,
    name: args.name,
    description: null,
    key: args.key ?? null,
    domainId: null,
    domain: args.domainSlug ? { slug: args.domainSlug } : null,
    linkType: args.linkType,
    expiresAt: null,
    emailProtected: false,
    emailAuthenticated: false,
    allowDownload: null,
    hasPassword: false,
    enableScreenshotProtection: null,
    enableScreenFencing: null,
    enableWatermark: null,
    enableAgreement: null,
    enableEmbed: false,
    isActive: true,
    isArchived: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    documentId: args.documentId ?? null,
    dataRoomId: args.dataRoomId ?? null,
    groupId: null,
    audienceType: "GENERAL",
    group: null,
    tags: [],
    _count: { views: 0, invitationCampaigns: 0 },
  };
}
