"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import {
  BarChart3,
  FileText,
  List,
  Shield,
  Stamp,
} from "@hvelv/ui/components/icons";

import type { NavEntry } from "@/components/layouts";
import { useAdvancedGate } from "@/features/billing";
import {
  trashLibraryNode,
  useAgreementsPicker,
  useLinksTableData,
  type LinkedRoomsMessage,
} from "@/features/content";
import useDocument from "@/features/documents/hooks/useDocument";
import { useAllDocumentVersions } from "@/features/documents/hooks/useDocumentVersions";
import { linkedRoomsMessage } from "@/features/documents/shared/linkedRoomsMessage";
import { useLinkPresets } from "@/features/links";
import { useOrg, useRenameTabTarget } from "@/features/organization";
import {
  resolveContentDisplayTags,
  useAssignTagsFlow,
  useTags,
} from "@/features/tags";
import { renameDocument } from "@/lib/actions/doc";
import { setLibraryVisible } from "@/lib/actions/libraryVisible";
import { trashDocs } from "@/lib/actions/trash";
import {
  DOCUMENT_DETAIL_TABS,
  type DocumentDetailTab,
} from "@/lib/constants/documentTabs";
import {
  invalidateOrgAgreements,
  invalidateOrgContent,
  invalidateOrgDocs,
  invalidateOrgFolders,
  invalidateRoomDocs,
} from "@/lib/query/invalidation";
import {
  getDataroomDocDetailUrl,
  roomUrlBySlug,
} from "@/lib/utils/routes/dataroomRoutes";
import {
  getOrgDocDetailUrl,
  getOrgDocsRootUrl,
} from "@/lib/utils/routes/orgDocumentsRoutes";

function resolveDocumentDetailTab(
  requestedTab: string | null,
): DocumentDetailTab {
  const allowedTabs: readonly string[] = DOCUMENT_DETAIL_TABS;
  return requestedTab && allowedTabs.includes(requestedTab)
    ? (requestedTab as DocumentDetailTab)
    : "overview";
}

function resolveDetailPageScope(input: {
  dataroomScoped: boolean;
  pathDataroomId?: string | undefined;
  queryDataroomId?: string | undefined;
}): { dataroomScopeId: string | undefined; isScopedRoomPage: boolean } {
  const dataroomScopeId =
    input.pathDataroomId?.trim() || input.queryDataroomId?.trim() || undefined;
  return {
    dataroomScopeId,
    isScopedRoomPage: input.dataroomScoped && Boolean(dataroomScopeId),
  };
}

function resolveDocumentTagTarget(input: {
  documentId: string;
  itemLabel: string;
  isScopedRoomPage: boolean;
  dataroomScopeId: string | undefined;
  nodeId?: string | null | undefined;
}) {
  return {
    contentType: "document" as const,
    id: input.documentId,
    itemLabel: input.itemLabel,
    ...(input.isScopedRoomPage && input.dataroomScopeId
      ? { dataRoomId: input.dataroomScopeId }
      : {
          ...(input.nodeId ? { nodeId: input.nodeId } : {}),
        }),
  };
}

interface DocumentDetailPageOptions {
  organizationSlug: string;
  documentId: string;
  dataroomId?: string | undefined;
  dataroomScoped?: boolean | undefined;
}

export function useDocumentDetailPage({
  organizationSlug,
  documentId,
  dataroomId: pathDataroomId,
  dataroomScoped = false,
}: DocumentDetailPageOptions) {
  const { t, i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const router = useRouter();
  const searchParams = useSearchParams();

  const requestedTab = searchParams.get("tab");
  const activeTab = resolveDocumentDetailTab(requestedTab);
  const isOverviewTab = activeTab === "overview";
  const isAnalyticsTab = activeTab === "analytics";
  const isVersionsTab = activeTab === "versions";
  const isPermissionsTab = activeTab === "permissions";
  const isActivityTab = activeTab === "activity";
  const { dataroomScopeId, isScopedRoomPage } = resolveDetailPageScope({
    dataroomScoped,
    pathDataroomId,
    queryDataroomId: searchParams.get("dataroomId") ?? undefined,
  });
  const showsLinksTable =
    !isScopedRoomPage &&
    !isAnalyticsTab &&
    !isVersionsTab &&
    !isPermissionsTab &&
    !isActivityTab;
  const renameTarget = useRenameTabTarget();

  const {
    organization,
    isPending: orgIsPending,
    isFetching: orgIsFetching,
    error: orgError,
    refetch: refetchOrganization,
    organizationId,
    can,
  } = useOrg();

  const {
    links,
    total: linksTotal,
    pageCount: linksPageCount,
    perPage: linksPerPage,
    isPending: linksIsPending,
    isFetching: linksIsFetching,
    error: linksError,
    refetch: refetchLinks,
    linkTableFilters,
  } = useLinksTableData({
    organizationSlug,
    organizationId,
    documentId,
    enabled: showsLinksTable,
    isDocumentLinks: true,
  });

  const {
    document,
    isPending: docIsPending,
    isFetching: docIsFetching,
    error: docError,
    refetch: refetchDocument,
  } = useDocument({
    organizationSlug,
    organizationId,
    documentId,
  });

  useEffect(() => {
    if (!document?.name || !renameTarget) return;
    renameTarget(
      {
        kind: "document",
        documentId,
        ...(dataroomScopeId ? { dataroomId: dataroomScopeId } : {}),
      },
      document.name,
      document.contentType ?? document.type ?? undefined,
    );
  }, [
    dataroomScopeId,
    document?.contentType,
    document?.name,
    document?.type,
    documentId,
    renameTarget,
  ]);

  const [isRenaming, setIsRenaming] = useState(false);
  const [linkedRooms, setLinkedRooms] = useState<LinkedRoomsMessage | null>(
    null,
  );

  const { linkPresets } = useLinkPresets({
    organizationSlug,
    organizationId,
    enabled: !isScopedRoomPage,
  });

  const { tags } = useTags({
    organizationSlug,
    organizationId,
  });

  const assignTagsFlow = useAssignTagsFlow(organizationSlug);

  const documentDisplayTags = useMemo(
    () =>
      resolveContentDisplayTags(
        document?.tagIds ?? [],
        assignTagsFlow.tagOptions,
      ),
    [document?.tagIds, assignTagsFlow.tagOptions],
  );

  const handleOpenAssignTags = useCallback(() => {
    if (!document) return;
    void assignTagsFlow.openSingle(
      resolveDocumentTagTarget({
        documentId: document.id,
        itemLabel: document.name,
        isScopedRoomPage,
        dataroomScopeId,
        nodeId: document.nodeId,
      }),
    );
  }, [assignTagsFlow, dataroomScopeId, document, isScopedRoomPage]);

  const handleFilterByTag = useCallback(
    (tagId: string) => {
      router.push(
        getOrgDocsRootUrl(organizationSlug, "organization", {
          tagIds: [tagId],
        }),
      );
    },
    [organizationSlug, router],
  );

  const { agreements } = useAgreementsPicker(
    organizationSlug,
    !isScopedRoomPage,
    organizationId,
  );

  const advGate = useAdvancedGate(organizationSlug, "emailInvites");
  const trashGate = useAdvancedGate(organizationSlug, "trashRecovery");
  const trashGuard = trashGate.guard;

  const { versions } = useAllDocumentVersions({
    organizationSlug,
    documentId,
    enabled: isAnalyticsTab,
  });

  const [isReplaceAgreementOpen, setIsReplaceAgreementOpen] = useState(false);

  const handleReplaceSuccess = useCallback(async () => {
    setIsReplaceAgreementOpen(false);
    await refetchDocument();
    await Promise.all([
      invalidateOrgAgreements(organizationSlug),
      ...(dataroomScopeId
        ? [invalidateRoomDocs(organizationSlug, dataroomScopeId)]
        : []),
    ]);
  }, [dataroomScopeId, refetchDocument, organizationSlug]);

  const saveDocumentName = useCallback(
    async (nextName: string) => {
      if (!document) return;
      if (nextName === document.name) return;

      setIsRenaming(true);
      try {
        if (!organization?.id) {
          toast.error(t`Organization not loaded`);
          return false;
        }
        const result = await renameDocument({
          documentId: document.id,
          organizationId: organization.id,
          name: nextName,
        });
        if (!result.success) {
          toast.error(result.error || t`Failed to rename document`);
          return false;
        }
        // Rename committed: a refresh failure must not roll the draft back.
        try {
          await Promise.all([
            invalidateOrgDocs(organizationSlug),
            ...(dataroomScopeId
              ? [invalidateRoomDocs(organizationSlug, dataroomScopeId)]
              : []),
          ]);
        } catch (error) {
          console.error("Renamed but refresh failed:", error);
        }
        return true;
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : t`Failed to rename document`,
        );
        return false;
      } finally {
        setIsRenaming(false);
      }
    },
    [document, dataroomScopeId, organization, organizationSlug, t],
  );

  const startRename = useCallback(() => setIsRenaming(true), []);

  const handleSetLibraryVisible = useCallback(
    (visible: boolean) => {
      if (!document || !organization?.id) return;
      const promise = setLibraryVisible({
        documentId: document.id,
        libraryVisible: visible,
        organizationId: organization.id,
      }).then(async (result) => {
        if (!result.success) {
          throw new Error(result.error || t`Failed to update document`);
        }
        await Promise.all([
          invalidateOrgDocs(organizationSlug),
          invalidateOrgFolders(organizationSlug),
          ...(dataroomScopeId
            ? [invalidateRoomDocs(organizationSlug, dataroomScopeId)]
            : []),
        ]);
        void refetchDocument();
      });
      toast.promise(promise, {
        loading: visible
          ? t`Showing in All Documents...`
          : t`Hiding from All Documents...`,
        success: visible
          ? t`Shown in All Documents`
          : t`Hidden from All Documents`,
        error: (error: unknown) =>
          error instanceof Error ? error.message : t`Failed to update document`,
      });
    },
    [
      dataroomScopeId,
      document,
      organization?.id,
      organizationSlug,
      refetchDocument,
      t,
    ],
  );

  const trashNow = useCallback(async () => {
    if (!document || !organization?.id) return;
    const result = await trashDocs({
      documentIds: [document.id],
      organizationId: organization.id,
    });
    if (!result.success) {
      // Personal-only docs have no LIBRARY placement: use the personal node endpoint.
      const personal = document.nodeId
        ? await trashLibraryNode({
            nodeId: document.nodeId,
            space: "personal",
          }).catch(() => null)
        : null;
      if (!personal?.success) {
        toast.error(result.error || t`Failed to delete document`);
        return;
      }
    }
    await Promise.all([
      invalidateOrgDocs(organizationSlug),
      invalidateOrgContent(organizationSlug),
      invalidateOrgFolders(organizationSlug),
    ]);
    toast.success(t`Document deleted`);
    router.push(
      dataroomScopeId
        ? roomUrlBySlug(organizationSlug, dataroomScopeId)
        : getOrgDocsRootUrl(organizationSlug, "organization"),
    );
  }, [
    dataroomScopeId,
    document,
    organization?.id,
    organizationSlug,
    router,
    t,
  ]);

  const handleTrash = useCallback(() => {
    if (!document) return false;
    const rooms = linkedRoomsMessage(document.datarooms, tr);
    if (rooms) {
      setLinkedRooms(rooms);
      return false;
    }

    let started = false;
    trashGuard(() => {
      started = true;
      void trashNow();
    });
    return started;
  }, [document, trashGuard, trashNow, tr]);

  const isAgreement = Boolean(document?.isAgreement);
  const isArchived = Boolean(document?.isArchived);

  const canCollectAcceptances =
    can("admin") && (isAgreement || (document?.agreementLinksCount ?? 0) > 0);

  const navigationItems: NavEntry[] = useMemo(() => {
    if (isScopedRoomPage && dataroomScopeId) {
      const roomDocUrl = (tab?: string) =>
        getDataroomDocDetailUrl(organizationSlug, dataroomScopeId, documentId, {
          tab,
        });
      return [
        {
          label: t`Overview`,
          href: roomDocUrl(),
          icon: <List className="h-4 w-4" />,
          active: isOverviewTab,
        },
        {
          label: t`Analytics`,
          href: roomDocUrl("analytics"),
          icon: <BarChart3 className="h-4 w-4" />,
          active: isAnalyticsTab,
        },
        {
          label: t`Versions`,
          href: roomDocUrl("versions"),
          icon: <FileText className="h-4 w-4" />,
          active: isVersionsTab,
        },
        {
          label: t`Permissions`,
          href: roomDocUrl("permissions"),
          icon: <Shield className="h-4 w-4" />,
          active: isPermissionsTab,
        },
        ...(canCollectAcceptances
          ? [
              {
                label: t`Agreement activity`,
                href: roomDocUrl("activity"),
                icon: <Stamp className="h-4 w-4" />,
                active: isActivityTab,
              },
            ]
          : []),
      ];
    }

    return [
      {
        label: t`Overview`,
        href: getOrgDocDetailUrl(organizationSlug, documentId, {
          tab: "overview",
          dataroomId: dataroomScopeId,
        }),
        icon: <List className="h-4 w-4" />,
        active: isOverviewTab,
      },
      {
        label: t`Analytics`,
        href: getOrgDocDetailUrl(organizationSlug, documentId, {
          tab: "analytics",
          dataroomId: dataroomScopeId,
        }),
        icon: <BarChart3 className="h-4 w-4" />,
        active: isAnalyticsTab,
      },
      {
        label: t`Versions`,
        href: getOrgDocDetailUrl(organizationSlug, documentId, {
          tab: "versions",
          dataroomId: dataroomScopeId,
        }),
        icon: <FileText className="h-4 w-4" />,
        active: isVersionsTab,
      },
      {
        label: t`Permissions`,
        href: getOrgDocDetailUrl(organizationSlug, documentId, {
          tab: "permissions",
          dataroomId: dataroomScopeId,
        }),
        icon: <Shield className="h-4 w-4" />,
        active: isPermissionsTab,
      },
      ...(canCollectAcceptances
        ? [
            {
              label: t`Agreement activity`,
              href: getOrgDocDetailUrl(organizationSlug, documentId, {
                tab: "activity",
                dataroomId: dataroomScopeId,
              }),
              icon: <Stamp className="h-4 w-4" />,
              active: isActivityTab,
            },
          ]
        : []),
    ];
  }, [
    organizationSlug,
    documentId,
    dataroomScopeId,
    isScopedRoomPage,
    isOverviewTab,
    isAnalyticsTab,
    isVersionsTab,
    isPermissionsTab,
    isActivityTab,
    canCollectAcceptances,
    t,
  ]);

  return {
    activeTab,
    isOverviewTab,
    isScopedRoomPage,
    showsLinksTable,
    dataroomScopeId,
    links,
    linksTotal,
    linksPageCount,
    linksPerPage,
    linksIsPending,
    linksIsFetching,
    linksError,
    refetchLinks,
    linkTableFilters,
    organization,
    organizationId,
    orgIsPending,
    orgIsFetching,
    orgError,
    refetchOrganization,
    document,
    docIsPending,
    docIsFetching,
    docError,
    refetchDocument,
    isRenaming,
    setIsRenaming,
    linkPresets,
    tags,
    assignTagsFlow,
    documentDisplayTags,
    handleOpenAssignTags,
    handleFilterByTag,
    startRename,
    handleSetLibraryVisible,
    handleTrash,
    linkedRooms,
    closeLinkedRooms: () => setLinkedRooms(null),
    trashLimitDialog: trashGate.LimitDialog,
    agreements,
    advGate,
    versions,
    isReplaceAgreementOpen,
    setIsReplaceAgreementOpen,
    handleReplaceSuccess,
    saveDocumentName,
    isAgreement,
    isArchived,
    canCollectAcceptances,
    navigationItems,
  };
}
