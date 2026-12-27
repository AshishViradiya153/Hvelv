import { isOrgAppSection } from "@/features/organization/shell/orgAppSections";
import { isValidContentFilter, type ContentFilter } from "@/lib/constants";

export type CrumbIcon =
  | "agreements"
  | "analytics"
  | "apiKeys"
  | "auditLog"
  | "billing"
  | "brandKits"
  | "contact"
  | "contacts"
  | "content"
  | "dataroom"
  | "datarooms"
  | "deleted"
  | "developers"
  | "document"
  | "documents"
  | "domain"
  | "downloads"
  | "edit"
  | "emailInvitations"
  | "fileRequests"
  | "folder"
  | "general"
  | "group"
  | "groups"
  | "invitations"
  | "links"
  | "linkPreset"
  | "members"
  | "new"
  | "newFiles"
  | "notifications"
  | "organization"
  | "overview"
  | "permissions"
  | "qa"
  | "settings"
  | "storage"
  | "tags"
  | "tasks"
  | "versions"
  | "watermark"
  | "webhooks";

interface Crumb {
  label: string;
  href?: string | undefined;
  isActive?: boolean | undefined;
  className?: string | undefined;
  icon?: CrumbIcon | undefined;
}

export interface Breadcrumbs {
  items: Crumb[];
  shouldShow: boolean;
}

export interface BreadcrumbPathOptions {
  filter: string | null;
  slug: string | null;
  dataroomId: string | null;
  documentId: string | null;
  dataroomPage: string | null;
  groupId: string | null;
  viewerId: string | null;
  linkId: string | null;
}

/** Navigation is id-based (?folderId=) - no path segments are resolved here. */
export const parseBreadcrumbPath = (
  pathname: string,
): BreadcrumbPathOptions => {
  if (!pathname.startsWith("/organization/")) {
    return {
      filter: null,
      slug: null,
      dataroomId: null,
      documentId: null,
      dataroomPage: null,
      groupId: null,
      viewerId: null,
      linkId: null,
    };
  }

  const segments = pathname.split("/").filter(Boolean);
  if (segments.length < 2) {
    return {
      filter: null,
      slug: null,
      dataroomId: null,
      documentId: null,
      dataroomPage: null,
      groupId: null,
      viewerId: null,
      linkId: null,
    };
  }

  const orgSlug = segments[1];
  let activeFilter: ContentFilter = "organization";
  let dataroomId: string | null;
  let documentId: string | null;
  let dataroomPage: string | null;
  let groupId: string | null = null;
  let viewerId: string | null;

  if (segments.length >= 3 && segments[2] === "contacts") {
    if (segments.length === 3) {
      return {
        filter: null,
        slug: orgSlug || null,
        dataroomId: null,
        documentId: null,
        dataroomPage: null,
        groupId: null,
        viewerId: null,
        linkId: null,
      };
    } else if (segments.length >= 4) {
      viewerId = segments[3] || null;
      return {
        filter: null,
        slug: orgSlug || null,
        dataroomId: null,
        documentId: null,
        dataroomPage: null,
        groupId: null,
        viewerId,
        linkId: null,
      };
    }
  }

  if (segments.length >= 3 && segments[2] === "datarooms") {
    if (segments.length === 3) {
      return {
        filter: null,
        slug: orgSlug || null,
        dataroomId: null,
        documentId: null,
        dataroomPage: null,
        groupId: null,
        viewerId: null,
        linkId: null,
      };
    }

    dataroomId = segments[3] || null;

    if (segments[4] === "documents" && segments[5]) {
      return {
        filter: null,
        slug: orgSlug || null,
        dataroomId,
        documentId: segments[5],
        dataroomPage: "content",
        groupId: null,
        viewerId: null,
        linkId: null,
      };
    }

    if (segments.length >= 5 && segments[4] === "groups") {
      groupId = segments[5] || null;
      return {
        filter: null,
        slug: orgSlug || null,
        dataroomId,
        documentId: null,
        dataroomPage: "groups",
        groupId,
        viewerId: null,
        linkId: null,
      };
    }

    const pageSegment = segments[4];
    const validPages = [
      "links-permissions",
      "analytics",
      "audit-log",
      "tasks",
      "qa",
      "settings",
    ];
    if (pageSegment && validPages.includes(pageSegment)) {
      dataroomPage = pageSegment;
    } else if (pageSegment === "deleted") {
      dataroomPage = "content";
    } else {
      dataroomPage = "content";
    }

    return {
      filter: null,
      slug: orgSlug || null,
      dataroomId,
      documentId: null,
      dataroomPage,
      groupId,
      viewerId: null,
      linkId: null,
    };
  }

  const secondSegment = segments[2];

  if (segments.length === 4 && secondSegment === "links" && segments[3]) {
    return {
      filter: null,
      slug: orgSlug || null,
      dataroomId: null,
      documentId: null,
      dataroomPage: null,
      groupId: null,
      viewerId: null,
      linkId: segments[3] || null,
    };
  }

  if (segments.length >= 3 && secondSegment && isOrgAppSection(secondSegment)) {
    return {
      filter: null,
      slug: orgSlug || null,
      dataroomId: null,
      documentId: null,
      dataroomPage: null,
      groupId: null,
      viewerId: null,
      linkId: null,
    };
  }

  // Document detail: /organization/[slug]/[documentId]
  if (
    segments.length >= 3 &&
    secondSegment &&
    secondSegment !== "tree" &&
    secondSegment !== "folders" &&
    !isValidContentFilter(secondSegment)
  ) {
    documentId = secondSegment;
    return {
      filter: null,
      slug: orgSlug || null,
      dataroomId: null,
      documentId,
      dataroomPage: null,
      groupId: null,
      viewerId: null,
      linkId: null,
    };
  }

  if (
    segments.length > 2 &&
    secondSegment &&
    isValidContentFilter(secondSegment)
  ) {
    activeFilter = secondSegment;
  }

  return {
    filter: activeFilter,
    slug: orgSlug || null,
    dataroomId: null,
    documentId: null,
    dataroomPage: null,
    groupId: null,
    viewerId: null,
    linkId: null,
  };
};
