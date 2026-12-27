import { msg } from "@lingui/core/macro";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import type { DocumentDetailTab } from "@/lib/constants/documentTabs";
import type { Breadcrumbs, CrumbIcon } from "@/lib/utils/breadcrumb";
import {
  deletedRootUrl,
  folderHrefWithParams,
  getDataroomDocDetailUrl,
  groupsListUrl,
  linksPermissionsUrl,
  roomGroupUrl,
  roomPageUrl,
  roomsUrlBySlug,
  roomUrlBySlug,
} from "@/lib/utils/routes/dataroomRoutes";
import {
  getOrgDocDetailUrl,
  getPersonalFolderUrl,
} from "@/lib/utils/routes/orgDocumentsRoutes";
import {
  getOrgLinkDetailUrl,
  type LinkDetailTab,
} from "@/lib/utils/routes/orgLinkRoutes";
import {
  DEV_WH_PAGE,
  devKeysUrl,
  devWhUrl,
  NEW_FILES_PAGE,
  orgSettingsUrl,
  settingsEditUrl,
  settingsNewUrl,
  settingsUrlBySlug,
} from "@/lib/utils/routes/settingsRoutes";

export interface LinkDetailData {
  data: {
    id: string;
    name: string | null;
    document: { id: string; name: string } | null;
    dataroom: { id: string; name: string } | null;
  };
}

export interface BreadcrumbsItemsInput {
  pathname: string;
  slug: string | null;
  filter: string | null;
  openFolderId: string | null;
  folderCrumbs: Array<{ id: string; name: string }>;
  dataroomId: string | null;
  dataroomName: string | null;
  documentId: string | null;
  documentTab: DocumentDetailTab;
  dataroomScopeFromQuery: string | undefined;
  dataroomPage: string | null;
  groupId: string | null;
  groupName: string | null;
  groupDetailTab: string;
  viewerId: string | null;
  viewerName: string | null;
  linkId: string | null;
  linkData: LinkDetailData | undefined;
  linkTab: LinkDetailTab;
  searchParams: URLSearchParams;
  dataroomTrashView: boolean;
  translate: MsgTr;
}

const DOCUMENT_TAB_ICONS: Record<DocumentDetailTab, CrumbIcon> = {
  overview: "overview",
  analytics: "analytics",
  permissions: "permissions",
  versions: "versions",
  activity: "overview",
};

const SECTION_ICONS: Record<string, CrumbIcon> = {
  "file-requests": "fileRequests",
  agreements: "agreements",
  notifications: "notifications",
};

const GROUP_TAB_ICONS: Record<string, CrumbIcon> = {
  general: "general",
  members: "members",
  permissions: "permissions",
  links: "links",
  analytics: "analytics",
};

const DATAROOM_PAGE_ICONS: Record<string, CrumbIcon> = {
  content: "content",
  analytics: "analytics",
  "audit-log": "auditLog",
  qa: "qa",
  settings: "settings",
  groups: "groups",
  "links-permissions": "links",
  downloads: "downloads",
};

const DEV_PAGE_ICONS: Record<string, CrumbIcon> = {
  webhooks: "webhooks",
  "api-keys": "apiKeys",
};

const SETTINGS_PAGE_ICONS: Record<string, CrumbIcon> = {
  members: "members",
  billing: "billing",
  linkpreset: "linkPreset",
  "brand-kits": "brandKits",
  [NEW_FILES_PAGE]: "newFiles",
  watermark: "watermark",
  domain: "domain",
  storage: "storage",
  tags: "tags",
  invitations: "emailInvitations",
};

const CONTENT_FILTER_ICONS: Record<string, CrumbIcon> = {
  organization: "organization",
  deleted: "deleted",
};

export function buildBreadcrumbs({
  pathname,
  slug,
  filter,
  openFolderId,
  folderCrumbs,
  dataroomId,
  dataroomName,
  documentId,
  documentTab,
  dataroomScopeFromQuery,
  dataroomPage,
  groupId,
  groupName,
  groupDetailTab,
  viewerId,
  viewerName,
  linkId,
  linkData,
  linkTab,
  searchParams,
  dataroomTrashView,
  translate,
}: BreadcrumbsItemsInput): Breadcrumbs {
  const resolvedViewerName = viewerName ?? translate(msg`Contact`);

  const documentDetailTabLabels: Record<DocumentDetailTab, string> = {
    overview: translate(msg`Overview`),
    analytics: translate(msg`Analytics`),
    versions: translate(msg`Versions`),
    permissions: translate(msg`Permissions`),
    activity: translate(msg`Agreement activity`),
  };

  const groupTabLabels: Record<string, string> = {
    general: translate(msg`General`),
    members: translate(msg`Add Member`),
    permissions: translate(msg`Permissions`),
    links: translate(msg`Group Links`),
    analytics: translate(msg`Analytics`),
  };

  const dataroomPageLabels: Record<string, string> = {
    content: translate(msg`Content`),
    analytics: translate(msg`Analytics`),
    "audit-log": translate(msg`Audit Log`),
    qa: translate(msg`Q&A`),
    settings: translate(msg`Settings`),
    groups: translate(msg`Groups`),
    "links-permissions": translate(msg`Links & Permissions`),
    downloads: translate(msg`Downloads`),
  };

  const contentFilterLabels: Record<string, string> = {
    organization: translate(msg`Organization content`),
    deleted: translate(msg`Deleted content`),
  };

  if (
    pathname === "/" ||
    pathname.startsWith("/log-in") ||
    pathname.startsWith("/sign-up") ||
    pathname.startsWith("/forgot-password") ||
    pathname.startsWith("/reset-password") ||
    pathname.startsWith("/welcome") ||
    pathname === "/organizations"
  ) {
    return {
      items: [],
      shouldShow: false,
    };
  }

  const items: Breadcrumbs["items"] = [];

  if (pathname.startsWith("/organization/") && slug) {
    const segments = pathname.split("/").filter(Boolean);

    if (segments[2] === "personal") {
      const personalSection = segments[3];
      items.push({
        label: translate(msg`Personal Documents`),
        href: `/organization/${slug}/personal`,
        isActive:
          personalSection !== "downloads" && personalSection !== "trash",
        icon: "documents",
      });
      if (personalSection === "downloads") {
        items.push({
          label: translate(msg`Downloads`),
          href: `/organization/${slug}/personal/downloads`,
          isActive: true,
          icon: "downloads",
        });
      } else if (personalSection === "trash") {
        items.push({
          label: translate(msg`Trash`),
          href: `/organization/${slug}/personal/trash`,
          isActive: !openFolderId,
          icon: "documents",
        });
      }

      if (
        folderCrumbs.length > 0 &&
        (personalSection === "folders" ||
          personalSection === "trash" ||
          !personalSection)
      ) {
        folderCrumbs.forEach((crumb, index) => {
          items.push({
            label: crumb.name || translate(msg`Unknown`),
            href: getPersonalFolderUrl(slug, crumb.id, {
              inTrash: personalSection === "trash",
            }),
            isActive: index === folderCrumbs.length - 1,
            icon: "folder",
          });
        });
      }
    } else if (segments.length === 3 && segments[2] === "contacts") {
      items.push({
        label: translate(msg`Contacts`),
        href: `/organization/${slug}/contacts`,
        isActive: true,
        icon: "contacts",
      });
    } else if (segments.length === 3 && segments[2] === "downloads") {
      items.push({
        label: translate(msg`Downloads`),
        href: `/organization/${slug}/downloads`,
        isActive: true,
        icon: "downloads",
      });
    } else if (
      segments.length === 3 &&
      (segments[2] === "file-requests" ||
        segments[2] === "agreements" ||
        segments[2] === "notifications")
    ) {
      const section = segments[2];
      const sectionLabels: Record<string, string> = {
        "file-requests": translate(msg`Collect documents`),
        agreements: translate(msg`Agreements`),
        notifications: translate(msg`Notifications`),
      };
      items.push({
        label: sectionLabels[section] ?? section,
        href: `/organization/${slug}/${section}`,
        isActive: true,
        icon: SECTION_ICONS[section],
      });
    } else if (viewerId) {
      items.push({
        label: translate(msg`Contacts`),
        href: `/organization/${slug}/contacts`,
        icon: "contacts",
      });

      items.push({
        label: resolvedViewerName,
        href: `/organization/${slug}/contacts/${viewerId}`,
        isActive: true,
        className: "hover:underline",
        icon: "contact",
      });
    } else if (segments.length === 3 && segments[2] === "datarooms") {
      items.push({
        label: translate(msg`Data Rooms`),
        href: roomsUrlBySlug(slug),
        isActive: true,
        icon: "datarooms",
      });
    } else if (dataroomId) {
      items.push({
        label: translate(msg`Data Rooms`),
        href: roomsUrlBySlug(slug),
        icon: "datarooms",
      });

      items.push({
        label: dataroomName || translate(msg`Dataroom`),
        href: folderHrefWithParams(
          roomUrlBySlug(slug, dataroomId),
          null,
          searchParams,
        ),
        isActive: false,
        icon: "dataroom",
      });

      if (dataroomPage === "groups" && groupId) {
        items.push({
          label: translate(msg`Groups`),
          href: groupsListUrl(slug, dataroomId),
          icon: "groups",
        });

        items.push({
          label: groupName || translate(msg`Group`),
          href: roomGroupUrl(slug, dataroomId, groupId),
          isActive: false,
          icon: "group",
        });

        const tabLabel =
          groupTabLabels[groupDetailTab] ??
          groupTabLabels["general"] ??
          translate(msg`General`);
        items.push({
          label: tabLabel,
          href: `${roomGroupUrl(slug, dataroomId, groupId)}?tab=${groupDetailTab}`,
          isActive: true,
          icon: GROUP_TAB_ICONS[groupDetailTab] ?? "general",
        });
      } else if (dataroomPage === "links-permissions") {
        items.push({
          label: translate(msg`Links & Permissions`),
          href: linksPermissionsUrl(slug, dataroomId),
          isActive: true,
          icon: "links",
        });
      } else if (
        dataroomPage === "settings" &&
        searchParams.get("tab") === "members"
      ) {
        items.push({
          label: translate(msg`Members`),
          href: `${roomPageUrl(slug, dataroomId, "settings")}?tab=members`,
          isActive: !openFolderId,
          icon: "members",
        });
      } else if (dataroomPage) {
        const pageLabel = documentId
          ? documentDetailTabLabels[documentTab]
          : (dataroomPageLabels[dataroomPage] ?? dataroomPage);
        const pageHref = documentId
          ? getDataroomDocDetailUrl(slug, dataroomId, documentId, {
              tab: documentTab,
            })
          : dataroomPage === "content"
            ? folderHrefWithParams(
                roomPageUrl(slug, dataroomId, dataroomPage),
                null,
                searchParams,
              )
            : roomPageUrl(slug, dataroomId, dataroomPage);

        items.push({
          label: pageLabel,
          href: pageHref,
          isActive: !openFolderId,
          icon: documentId
            ? DOCUMENT_TAB_ICONS[documentTab]
            : (DATAROOM_PAGE_ICONS[dataroomPage] ?? "content"),
        });
      } else {
        items.push({
          label: translate(msg`Content`),
          href: folderHrefWithParams(
            roomPageUrl(slug, dataroomId, "content"),
            null,
            searchParams,
          ),
          isActive: !openFolderId,
          icon: "content",
        });
      }

      if (
        folderCrumbs.length > 0 &&
        (dataroomPage === "content" || !dataroomPage)
      ) {
        folderCrumbs.forEach((crumb, index) => {
          const href = folderHrefWithParams(
            dataroomTrashView
              ? deletedRootUrl(slug, dataroomId)
              : roomUrlBySlug(slug, dataroomId),
            crumb.id,
            searchParams,
          );
          items.push({
            label: crumb.name || translate(msg`Unknown`),
            href,
            isActive: index === folderCrumbs.length - 1,
            icon: "folder",
          });
        });
      }
    } else if (documentId) {
      const isPersonal = searchParams.get("space") === "personal";
      items.push({
        label: isPersonal
          ? translate(msg`Personal Documents`)
          : translate(msg`All Documents`),
        href: isPersonal
          ? `/organization/${slug}/personal`
          : `/organization/${slug}`,
        icon: "documents",
      });

      const tabLabel = documentDetailTabLabels[documentTab];
      items.push({
        label: tabLabel,
        href: getOrgDocDetailUrl(slug, documentId, {
          tab: documentTab,
          dataroomId: dataroomScopeFromQuery,
          ...(isPersonal ? { space: "personal" as const } : {}),
        }),
        isActive: true,
        icon: DOCUMENT_TAB_ICONS[documentTab],
      });
    } else if (linkId) {
      const linkTabLabels: Record<string, string> = {
        overview: translate(msg`Overview`),
        analytics: translate(msg`Analytics`),
        invitations: translate(msg`Invitations`),
      };
      const tabLabel = linkTabLabels[linkTab] ?? translate(msg`Overview`);

      if (linkData?.data.dataroom) {
        items.push({
          label: translate(msg`Data Rooms`),
          href: roomsUrlBySlug(slug),
          icon: "datarooms",
        });
        items.push({
          label: linkData.data.dataroom.name || translate(msg`Dataroom`),
          href: roomUrlBySlug(slug, linkData.data.dataroom.id),
          isActive: false,
          icon: "dataroom",
        });
      } else {
        items.push({
          label: translate(msg`All Documents`),
          href: `/organization/${slug}`,
          icon: "documents",
        });

        if (linkData?.data.document) {
          items.push({
            label: linkData.data.document.name,
            href: `/organization/${slug}/${linkData.data.document.id}`,
            isActive: false,
            icon: "document",
          });
        }
      }

      items.push({
        label: tabLabel,
        href: getOrgLinkDetailUrl(slug, linkId, { tab: linkTab }),
        isActive: true,
        icon:
          linkTab === "analytics"
            ? "analytics"
            : linkTab === "invitations"
              ? "invitations"
              : "overview",
      });
    } else if (segments.length > 2) {
      if (segments[2] === "settings") {
        items.push({
          label: translate(msg`Settings`),
          href: settingsUrlBySlug(slug),
          icon: "settings",
        });

        if (segments.length === 3) {
          items.push({
            label: translate(msg`General`),
            href: settingsUrlBySlug(slug),
            isActive: true,
            icon: "general",
          });
        } else if (segments.length > 3) {
          const settingsPage = segments[3];

          if (settingsPage === "developers") {
            items.push({
              label: translate(msg`Developers`),
              href: devWhUrl(slug),
              isActive: segments.length === 4,
              icon: "developers",
            });

            if (segments.length > 4) {
              const devPage = segments[4];
              const devPageLabels: Record<string, string> = {
                webhooks: translate(msg`Webhooks`),
                "api-keys": translate(msg`API keys`),
              };

              if (devPage && devPageLabels[devPage]) {
                const devHref =
                  devPage === "api-keys" ? devKeysUrl(slug) : devWhUrl(slug);
                items.push({
                  label: devPageLabels[devPage],
                  href: devHref,
                  isActive: segments.length === 5,
                  icon: DEV_PAGE_ICONS[devPage],
                });

                if (segments.length > 5 && devPage === "webhooks") {
                  const nested = segments[5];
                  if (nested === "new") {
                    items.push({
                      label: translate(msg`New`),
                      href: settingsNewUrl(slug, DEV_WH_PAGE),
                      isActive: true,
                      icon: "new",
                    });
                  } else if (segments.length === 7 && segments[6] === "edit") {
                    const webhookSegment = segments[5];
                    if (webhookSegment) {
                      items.push({
                        label: translate(msg`Edit`),
                        href: settingsEditUrl(
                          slug,
                          DEV_WH_PAGE,
                          webhookSegment,
                        ),
                        isActive: true,
                        icon: "edit",
                      });
                    }
                  }
                }
              }
            }
          } else {
            const settingsPageLabels: Record<string, string> = {
              members: translate(msg`Members`),
              billing: translate(msg`Billing and invoice`),
              linkpreset: translate(msg`Link Preset`),
              "brand-kits": translate(msg`Brand Kits`),
              [NEW_FILES_PAGE]: translate(msg`New files on links`),
              watermark: translate(msg`Watermark`),
              domain: translate(msg`Domain`),
              storage: translate(msg`Storage`),
              tags: translate(msg`Tags`),
              invitations: translate(msg`Email invitations`),
            };

            if (settingsPage && settingsPageLabels[settingsPage]) {
              items.push({
                label: settingsPageLabels[settingsPage],
                href: orgSettingsUrl(slug, settingsPage),
                isActive: segments.length === 4,
                icon: SETTINGS_PAGE_ICONS[settingsPage],
              });

              if (segments.length > 4) {
                const nestedPage = segments[4];
                if (nestedPage === "new") {
                  items.push({
                    label: translate(msg`New`),
                    href: settingsNewUrl(slug, settingsPage),
                    isActive: true,
                    icon: "new",
                  });
                } else if (segments.length === 6 && segments[5] === "edit") {
                  const settingsSegment = segments[4];
                  if (settingsSegment) {
                    items.push({
                      label: translate(msg`Edit`),
                      href: settingsEditUrl(
                        slug,
                        settingsPage,
                        settingsSegment,
                      ),
                      isActive: true,
                      icon: "edit",
                    });
                  }
                }
              }
            }
          }
        }
      } else if (filter) {
        const filterBase = `/organization/${slug}${filter !== "organization" ? `/${filter}` : ""}`;
        items.push({
          label: contentFilterLabels[filter] ?? filter,
          href: filterBase,
          isActive: !openFolderId,
          icon: CONTENT_FILTER_ICONS[filter],
        });

        if (folderCrumbs.length > 0) {
          folderCrumbs.forEach((crumb, index) => {
            items.push({
              label: crumb.name || translate(msg`Unknown`),
              href: folderHrefWithParams(filterBase, crumb.id, searchParams),
              isActive: index === folderCrumbs.length - 1,
              icon: "folder",
            });
          });
        }
      }
    } else if (filter) {
      items.push({
        label: contentFilterLabels[filter] ?? filter,
        href: `/organization/${slug}${filter !== "organization" ? `/${filter}` : ""}`,
        isActive: true,
        icon: CONTENT_FILTER_ICONS[filter],
      });
    }
  }

  if (pathname === "/members") {
    items.push({
      label: translate(msg`Members`),
      isActive: true,
      icon: "members",
    });
  }

  if (pathname === "/org-settings") {
    items.push({
      label: translate(msg`Organization Settings`),
      isActive: true,
      icon: "settings",
    });
  }

  return {
    items,
    shouldShow: items.length > 0,
  };
}
