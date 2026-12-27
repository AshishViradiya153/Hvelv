"use client";

import { useMemo, type ReactNode } from "react";
import { useParams, usePathname, useRouter } from "next/navigation";

import { useIsMobile } from "@hvelv/ui/hooks/useMobile";

import {
  ContentDialogsProvider,
  ContentEmptyProvider,
  Section,
  TreeSplit,
} from "@/features/content";
import {
  GlobalDropTarget,
  MoveScope,
  OrgTreeClient,
  TreeProvider,
  TreeShell,
  useOrgTreeRoot,
} from "@/features/folders";
import { useOrgIdentity } from "@/features/organization/hooks/org/directory/useOrg";
import { useTagFilterNavigation } from "@/features/tags";
import { DownloadsCenter } from "@/features/viewer";
import { useOpenFolderId } from "@/hooks/layout/useOpenFolderId";
import { useLocalStorageQuery } from "@/hooks/query/useLocalStorage";
import {
  isValidContentFilter,
  type ContentFilter,
  type RouteFilter,
} from "@/lib/constants";
import type { OrgScope } from "@/lib/query/orgScope";
import { orgDocsTreeCollapsedKey } from "@/lib/treeSidebar";
import {
  getOrgDocsRootUrl,
  getPersonalDocsRootUrl,
  isOrgDownloadsPathname,
} from "@/lib/utils/routes/orgDocumentsRoutes";

function useDocsRoute() {
  const params = useParams();
  const pathname = usePathname();
  const organizationSlug = String(params["slug"]);

  const pathSegments = useMemo(() => {
    const slugIndex = pathname.indexOf(organizationSlug);
    if (slugIndex === -1) return [];
    const afterSlug = pathname.slice(slugIndex + organizationSlug.length);
    return afterSlug.split("/").filter(Boolean);
  }, [pathname, organizationSlug]);

  const firstPathSegment = pathSegments[0];
  const isPersonal = firstPathSegment === "personal";
  const filterSegment = isPersonal ? pathSegments[1] : firstPathSegment;
  const filter: RouteFilter | undefined =
    isPersonal && filterSegment === "trash"
      ? "deleted"
      : filterSegment && isValidContentFilter(filterSegment)
        ? filterSegment
        : undefined;

  const folderId = useOpenFolderId();

  const activeFilter: ContentFilter =
    filter === "deleted" ? "deleted" : "organization";
  const space: "library" | "personal" = isPersonal ? "personal" : "library";

  return { organizationSlug, folderId, filter, activeFilter, space };
}

export default function OrganizationPage() {
  const { organizationSlug, folderId, filter, activeFilter, space } =
    useDocsRoute();
  const { organization, organizationId } = useOrgIdentity();

  return (
    <TreeProvider>
      <MoveScope
        organizationSlug={organizationSlug}
        organizationId={organization?.id ?? ""}
        isDataroom={false}
        space={space}
        activeFilter={activeFilter}
      >
        <ContentEmptyProvider>
          <TreeShell
            organizationSlug={organizationSlug}
            folderId={folderId}
            filter={filter}
            space={space}
          >
            <DocsWorkspace
              organizationSlug={organizationSlug}
              organizationId={organizationId}
              folderId={folderId}
              activeFilter={activeFilter}
              space={space}
            />
          </TreeShell>
        </ContentEmptyProvider>
      </MoveScope>
    </TreeProvider>
  );
}

function DocsWorkspace({
  organizationSlug,
  organizationId,
  folderId,
  activeFilter,
  space,
}: OrgScope & {
  folderId: string | null;
  activeFilter: ContentFilter;
  space: "library" | "personal";
}) {
  const isMobile = useIsMobile();
  const [collapsed, setCollapsed] = useLocalStorageQuery<boolean>(
    orgDocsTreeCollapsedKey(organizationSlug, space),
    false,
  );

  const tagIds = useTagFilterNavigation().selectedTagIds;

  // tagIds filter root badges only; the tree structure is unchanged.
  const { folders: rootFolders, isPending: treeIsPending } = useOrgTreeRoot({
    organizationSlug,
    organizationId,
    activeFilter,
    space,
    tagIds,
    enabled: !!organizationSlug,
  });

  const ready = !!organizationSlug;
  const treeSk = treeIsPending && rootFolders.length === 0;

  const renderTree = (opts: {
    sidebarStateOverride: "expanded" | "collapsed";
    onSidebarCollapseToggle?: (() => void) | undefined;
    isSidebarCollapsed?: boolean | undefined;
    inMobileSheet?: boolean | undefined;
  }): ReactNode => (
    <OrgTreeClient
      organizationSlug={organizationSlug}
      activeFilter={activeFilter}
      space={space}
      currentFolderId={folderId}
      initialFolders={rootFolders}
      tagIds={tagIds}
      isLoading={!ready || treeSk}
      sidebarStateOverride={opts.sidebarStateOverride}
      onSidebarCollapseToggle={opts.onSidebarCollapseToggle}
      isSidebarCollapsed={opts.isSidebarCollapsed}
      inMobileSheet={opts.inMobileSheet}
    />
  );

  const mobileTree =
    isMobile && ready
      ? renderTree({ sidebarStateOverride: "expanded", inMobileSheet: true })
      : undefined;

  const pathname = usePathname();
  const router = useRouter();
  const isDownloadsPage = isOrgDownloadsPathname(pathname);

  return (
    <ContentDialogsProvider organizationSlug={organizationSlug}>
      <GlobalDropTarget
        folderId={folderId}
        space={space}
        disabled={activeFilter === "deleted"}
      >
        <TreeSplit
          isMobile={isMobile}
          collapsed={collapsed}
          treeId="organization-docs-tree"
          sizes={{ defaultSize: 20, minSize: 15, maxSize: 35 }}
          tree={renderTree({
            sidebarStateOverride: collapsed ? "collapsed" : "expanded",
            onSidebarCollapseToggle: () => setCollapsed((v) => !v),
            isSidebarCollapsed: collapsed,
          })}
          content={
            isDownloadsPage ? (
              <DownloadsCenter
                dataroomId={null}
                source={space === "personal" ? "personal" : "org"}
                onBack={() =>
                  router.replace(
                    space === "personal"
                      ? getPersonalDocsRootUrl(organizationSlug)
                      : getOrgDocsRootUrl(organizationSlug, activeFilter),
                  )
                }
              />
            ) : (
              <Section
                organizationSlug={organizationSlug}
                activeFilter={activeFilter}
                space={space}
                mobileTree={mobileTree}
              />
            )
          }
        />
      </GlobalDropTarget>
    </ContentDialogsProvider>
  );
}
