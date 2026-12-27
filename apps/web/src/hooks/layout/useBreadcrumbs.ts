"use client";

import { useMemo } from "react";
import { usePathname } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import useRoom from "@/features/datarooms/hooks/rooms/useRoom";
import useGroup from "@/features/sharing/hooks/access/useGroup";
import { isDeletedContentSearchParam } from "@/lib/constants";
import {
  DOCUMENT_DETAIL_TABS,
  type DocumentDetailTab,
} from "@/lib/constants/documentTabs";
import { fetcher } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import { parseBreadcrumbPath, type Breadcrumbs } from "@/lib/utils/breadcrumb";
import {
  apiOrgNodesBreadcrumbUrl,
  apiRoomFolderBreadcrumbUrl,
  personalBreadcrumbUrl,
} from "@/lib/utils/routes/apiRoutes";
import { isDeletedPathname } from "@/lib/utils/routes/dataroomRoutes";
import { isPersonalTrashPathname } from "@/lib/utils/routes/orgDocumentsRoutes";
import { resolveLinkDetailTab } from "@/lib/utils/routes/orgLinkRoutes";

import { buildBreadcrumbs } from "./useBreadcrumbsItems";
import { useSearchQueryString } from "./useRouteConfig";

export function useBreadcrumbs(): Breadcrumbs {
  const { i18n } = useLingui();
  const translate = msgTr(i18n);
  const pathname = usePathname();
  const search = useSearchQueryString();
  const searchParams = useMemo(() => new URLSearchParams(search), [search]);
  const rawTab = searchParams.get("tab") ?? "overview";
  const documentTab: DocumentDetailTab = (
    DOCUMENT_DETAIL_TABS as readonly string[]
  ).includes(rawTab)
    ? (rawTab as DocumentDetailTab)
    : "overview";
  const dataroomScopeFromQuery =
    searchParams.get("dataroomId")?.trim() || undefined;
  const groupDetailTab = searchParams.get("tab") || "general";

  const {
    filter,
    slug,
    dataroomId,
    documentId,
    dataroomPage,
    groupId,
    viewerId,
    linkId,
  } = useMemo(() => parseBreadcrumbPath(pathname), [pathname]);

  const { organizationSlug: orgSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: slug,
  });

  const openFolderId = useMemo(() => {
    const match = pathname.match(/\/folders\/([^/]+)\/?$/);
    if (match?.[1]?.trim()) return match[1].trim();
    return null;
  }, [pathname]);

  const linkTab = resolveLinkDetailTab(searchParams.get("tab"));

  const dataroomTrashView =
    !!dataroomId &&
    (isDeletedPathname(pathname) ||
      isDeletedContentSearchParam(searchParams.get("activeFilter")));
  const pathnameSegments = pathname.split("/").filter(Boolean);
  const isPersonalPath = !dataroomId && pathnameSegments[2] === "personal";
  const personalTrash = isPersonalTrashPathname(pathname);

  const folderBreadcrumbUrl = useMemo(() => {
    if (!(orgSlug || organizationId) || !openFolderId) return null;

    if (dataroomId) {
      return orgDataKey(
        apiRoomFolderBreadcrumbUrl(
          orgSlug ?? "",
          dataroomId,
          openFolderId,
          dataroomTrashView,
        ),
        orgSlug,
        organizationId,
      );
    }

    return orgDataKey(
      isPersonalPath
        ? personalBreadcrumbUrl(
            personalTrash ? "deleted" : "organization",
            openFolderId,
          )
        : apiOrgNodesBreadcrumbUrl(
            orgSlug ?? "",
            filter || "organization",
            openFolderId,
          ),
      orgSlug,
      organizationId,
    );
  }, [
    isPersonalPath,
    personalTrash,
    orgSlug,
    organizationId,
    filter,
    openFolderId,
    dataroomId,
    dataroomTrashView,
  ]);

  const { data: folderData } = useQuery(
    apiQueryOptions<{
      folders?: Array<{ id: string | null; name: string }>;
      data?: { folders?: Array<{ id: string | null; name: string }> };
    }>(
      folderBreadcrumbUrl,
      "hooks/layout/useBreadcrumbs:folderBreadcrumbUrl",
      fetcher,
    ),
  );

  const folderCrumbs = useMemo(() => {
    const folders = folderData?.data?.folders ?? folderData?.folders ?? [];
    return folders.filter((f) => f.id !== null) as Array<{
      id: string;
      name: string;
    }>;
  }, [folderData]);

  const { dataroom } = useRoom({
    organizationSlug: orgSlug || "",
    organizationId,
    dataroomId: dataroomId || "",
    enabled: Boolean(dataroomId),
  });

  const dataroomName = dataroom?.name || null;

  const { group } = useGroup({
    organizationSlug: orgSlug || "",
    organizationId,
    groupId: groupId || "",
    enabled: !!(orgSlug || organizationId) && !!groupId,
  });

  const groupName = group?.name || null;

  const viewerUrl = orgDataKey(
    (orgSlug || organizationId) && viewerId
      ? `/api/v1/contacts/${viewerId}/viewer`
      : null,
    orgSlug,
    organizationId,
  );
  const { data: viewerStamp } = useQuery(
    apiQueryOptions<{
      data: {
        id: string;
        email: string;
        lastViewerName: string | null;
      };
    }>(viewerUrl, "hooks/layout/useBreadcrumbs:viewerUrl", fetcher),
  );

  const viewerName =
    viewerStamp?.data.lastViewerName ||
    viewerStamp?.data.email.split("@")[0] ||
    null;

  const linkDetailUrl = orgDataKey(
    (orgSlug || organizationId) && linkId
      ? `/api/v1/links/${linkId}/detail`
      : null,
    orgSlug,
    organizationId,
  );
  const { data: linkData } = useQuery(
    apiQueryOptions<{
      data: {
        id: string;
        name: string | null;
        document: { id: string; name: string } | null;
        dataroom: { id: string; name: string } | null;
      };
    }>(linkDetailUrl, "hooks/layout/useBreadcrumbs:linkDetailUrl", fetcher),
  );

  return useMemo(
    () =>
      buildBreadcrumbs({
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
      }),
    [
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
    ],
  );
}
