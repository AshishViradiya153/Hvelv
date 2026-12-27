"use client";

import { useCallback, useMemo, useRef, useState, useTransition } from "react";
import { useLingui } from "@lingui/react/macro";
import { parseAsBoolean, useQueryState } from "nuqs";
import { toast } from "sonner";

import { copyToClipboard } from "@hvelv/ui/lib/utils";

import { useAdvancedGate, type AdvancedGate } from "@/features/billing";
import {
  isLinkListFilterActive,
  useLinkFilters,
  type AgreementOption,
  type LinkListFilters,
} from "@/features/content";
import { csvImportKbdText } from "@/features/links/components/shortcuts/linkShortcutKeys";
import type { Link } from "@/features/links/hooks/useLinks";
import useLinksViewsCount from "@/features/links/hooks/useLinksViewsCount";
import { useDomains, useOrganization } from "@/features/organization";
import { toTagOptions, useAssignTagsFlow, type Tag } from "@/features/tags";
import { LINK_DEFAULT_DOMAIN_VALUE } from "@/lib/constants/linkFilters";
import { linksNameParser } from "@/lib/localization/nuqs";
import { useIsApplePlatform } from "@/lib/utils/platform";
import { toggleSetValue } from "@/lib/utils/toggleSetValue";

import { resolveLinkUrl } from "../../utils/linkUrl";

export interface LinksTableProps {
  links: Link[];
  total: number;
  pageCount: number;
  perPage: number;
  documentId?: string | undefined;
  dataRoomId?: string | undefined;
  groupId?: string | undefined;
  organizationSlug: string;
  organizationId: string;
  linkPresets: Array<{ id: string; name: string; isDefault: boolean }>;
  agreements: AgreementOption[];
  tags: Tag[];
  documentDownloadOnly?: boolean | undefined;
  documentType?: string | null | undefined;
  fileRequestMode?: boolean | undefined;
  resourceName?: string | undefined;
  advGate?: AdvancedGate | undefined;
  linkTableFilters: LinkListFilters;
  readOnly?: boolean | undefined;
  emptyReason?: "no_visible_rooms" | undefined;
  isLoading?: boolean | undefined;
  isFetching?: boolean | undefined;
  error?: unknown;
  onRetry?: (() => void) | undefined;
}

type LinksTableStateOptions = Omit<
  LinksTableProps,
  | "total"
  | "pageCount"
  | "perPage"
  | "isLoading"
  | "isFetching"
  | "error"
  | "onRetry"
>;

export function useLinksTableState({
  links,
  documentId,
  dataRoomId,
  groupId,
  organizationSlug,
  organizationId,
  linkPresets,
  agreements,
  tags,
  documentDownloadOnly = false,
  documentType,
  fileRequestMode = false,
  resourceName,
  advGate: shared,
  linkTableFilters,
}: LinksTableStateOptions) {
  const { t } = useLingui();
  const isApple = useIsApplePlatform();
  const [isBulkOpen, setBulkOpen] = useState(false);
  const isDocumentLinks = Boolean(documentId) && dataRoomId === undefined;
  const showDataroomAudienceFilter =
    dataRoomId !== undefined && groupId === undefined;
  const hasLinkTableListFilter = useMemo(
    () => isLinkListFilterActive(linkTableFilters, { isDocumentLinks }),
    [isDocumentLinks, linkTableFilters],
  );
  const { domains: filterDomains } = useDomains({
    organizationSlug,
    organizationId,
    archived: false,
    pageSize: 100,
    enabled: Boolean(organizationSlug || organizationId),
  });
  const domainFilterOptions = useMemo(
    () => [
      { id: LINK_DEFAULT_DOMAIN_VALUE, label: t`Default domain` },
      ...filterDomains.map((domain) => ({ id: domain.id, label: domain.slug })),
    ],
    [filterDomains, t],
  );
  const linkTagOptions = useMemo(() => toTagOptions(tags), [tags]);
  const linkActiveFilterItems = useLinkFilters(linkTableFilters, {
    showDataroomAudienceFilter,
    isDocumentLinks,
    domainOptions: domainFilterOptions,
    tagOptions: linkTagOptions,
  });
  const [isPending, startTransition] = useTransition();

  const csvImportShortcut = csvImportKbdText(groupId, isApple);

  const [isArchivedView, setIsArchivedView] = useQueryState(
    "isArchived",
    parseAsBoolean.withDefault(false),
  );

  const [nameFilter, setNameFilter] = useQueryState("name", linksNameParser);

  const handleToggleArchived = useCallback(() => {
    void setIsArchivedView((prev) => !prev);
  }, [setIsArchivedView]);
  const [isEditOpen, setEditOpen] = useState(false);
  const [isBulkArchiveOpen, setBulkArchiveOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<Link | null>(null);
  const [bulkArchiveLinks, setBulkArchiveLinks] = useState<Link[]>([]);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [indexDialogLink, setIndexDialogLink] = useState<Link | null>(null);
  const [isIndexOpen, setIndexOpen] = useState(false);
  const [permissionsLink, setPermissionsLink] = useState<Link | null>(null);
  const [isPermissionsOpen, setIsPermissionsOpen] = useState(false);
  const [scrollToNewFiles, setScrollToNewFiles] = useState(false);
  const hasPendingPermChangesRef = useRef(false);
  const [confirmPermsClose, setConfirmPermsClose] = useState(false);
  const [embedDialogLink, setEmbedDialogLink] = useState<Link | null>(null);
  const [isEmbedOpen, setEmbedOpen] = useState(false);
  const [sendInvitationLink, setSendInvitationLink] = useState<Link | null>(
    null,
  );
  const [retargetLink, setRetargetLink] = useState<Link | null>(null);
  const { organization } = useOrganization({
    organizationSlug,
    enabled: !!organizationSlug,
  });
  // Own gate when parent does not share one (email default; collect via guard hit).
  const owned = useAdvancedGate(
    organizationSlug,
    "emailInvites",
    shared == null,
  );
  const advGate = shared ?? owned;
  const assignTagsFlow = useAssignTagsFlow(organizationSlug);

  const handleCopyLink = useCallback(
    async (link: Link, event: React.MouseEvent) => {
      event.stopPropagation();

      const linkUrl = resolveLinkUrl(link);

      copyToClipboard(
        linkUrl,
        () => {
          setCopiedLinkId(link.id);
          toast.success(t`Link copied to clipboard`, {
            description: linkUrl,
          });
          setTimeout(() => {
            setCopiedLinkId(null);
          }, 2000);
        },
        (error) => {
          console.error("Failed to copy link:", error);
          toast.error(t`Failed to copy link`);
        },
      );
    },
    [t],
  );

  const toggleRowExpanded = useCallback((linkId: string) => {
    setExpandedRows((prev) => {
      return toggleSetValue(prev, linkId);
    });
  }, []);

  const isDataroomLinks = dataRoomId !== undefined;

  const { viewsCount: realtimeViewsCount } = useLinksViewsCount({
    organizationSlug,
    organizationId,
    documentId,
    dataRoomId,
    enabled: links.length > 0 && !isArchivedView && !fileRequestMode,
  });

  const getViewCount = useCallback(
    (link: Link): number => {
      return realtimeViewsCount[link.id] ?? link._count.views;
    },
    [realtimeViewsCount],
  );

  const selectedLinkTagIds = linkTableFilters.tag.selectedIds;
  const toggleLinkTag = linkTableFilters.tag.toggle;

  return {
    organizationSlug,
    organizationId,
    documentId,
    dataRoomId,
    groupId,
    linkPresets,
    agreements,
    documentDownloadOnly,
    documentType,
    fileRequestMode,
    resourceName,
    isPending,
    startTransition,
    isBulkOpen,
    setBulkOpen,
    isDocumentLinks,
    showDataroomAudienceFilter,
    isDataroomLinks,
    hasLinkTableListFilter,
    domainFilterOptions,
    linkTagOptions,
    linkActiveFilterItems,
    csvImportShortcut,
    isArchivedView,
    handleToggleArchived,
    nameFilter,
    setNameFilter,
    isEditOpen,
    setEditOpen,
    editingLink,
    setEditingLink,
    isBulkArchiveOpen,
    setBulkArchiveOpen,
    bulkArchiveLinks,
    setBulkArchiveLinks,
    copiedLinkId,
    setCopiedLinkId,
    expandedRows,
    setExpandedRows,
    toggleRowExpanded,
    indexDialogLink,
    setIndexDialogLink,
    isIndexOpen,
    setIndexOpen,
    permissionsLink,
    setPermissionsLink,
    isPermissionsOpen,
    setIsPermissionsOpen,
    scrollToNewFiles,
    setScrollToNewFiles,
    hasPendingPermChangesRef,
    confirmPermsClose,
    setConfirmPermsClose,
    embedDialogLink,
    setEmbedDialogLink,
    isEmbedOpen,
    setEmbedOpen,
    sendInvitationLink,
    setSendInvitationLink,
    retargetLink,
    setRetargetLink,
    organization,
    owned,
    advGate,
    assignTagsFlow,
    getViewCount,
    selectedLinkTagIds,
    toggleLinkTag,
    handleCopyLink,
  };
}

export type LinksTableStateApi = ReturnType<typeof useLinksTableState>;
