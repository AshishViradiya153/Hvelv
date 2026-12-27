"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { useSearchParams } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { PUBLIC_APP_URL } from "@hvelv/shared/lib/brand";
import { BarChart3, List, Mail } from "@hvelv/ui/components/icons";

import type { NavEntry } from "@/components/layouts";
import { useAdvancedGate } from "@/features/billing";
import { useLinkPage } from "@/features/links/hooks/useLinkPage";
import { buildLinkPreviewUrl } from "@/features/links/shared/viewerUrl.ts";
import { useOrg, useRenameTabTarget } from "@/features/organization";
import { useAssignTagsFlow } from "@/features/tags";
import {
  generatePreviewToken,
  renameLink,
  toggleLinkActive,
} from "@/lib/actions/link";
import { LINK_TYPE } from "@/lib/constants/linkTypes";
import { invalidateOrgLinks } from "@/lib/query/invalidation";
import {
  getOrgLinkDetailUrl,
  resolveLinkDetailTab,
} from "@/lib/utils/routes/orgLinkRoutes";

interface LinkDetailPageOptions {
  organizationSlug: string;
  linkId: string;
}

export function useLinkDetailPage({
  organizationSlug,
  linkId,
}: LinkDetailPageOptions) {
  const { t } = useLingui();
  const searchParams = useSearchParams();
  const activeTab = resolveLinkDetailTab(searchParams.get("tab"));
  const renameTarget = useRenameTabTarget();

  const {
    organization,
    organizationId,
    isPending: orgIsPending,
    error: orgError,
  } = useOrg();
  const {
    link,
    isPending: linkIsPending,
    error: linkError,
  } = useLinkPage({ organizationSlug, organizationId, linkId });

  // The tab bar resolves its own labels; a rename is pushed explicitly so the
  // tab stays correct while the user is on another page.
  useEffect(() => {
    if (!link?.name?.trim() || !renameTarget) return;
    renameTarget({ kind: "link", linkId }, link.name);
  }, [link?.name, linkId, renameTarget]);

  const [isRenaming, setIsRenaming] = useState(false);
  const assignTagsFlow = useAssignTagsFlow(organizationSlug);
  const advGate = useAdvancedGate(organizationSlug, "emailInvites");
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [isPermissionsOpen, setIsPermissionsOpen] = useState(false);
  const [confirmPermsClose, setConfirmPermsClose] = useState(false);
  const hasPendingPermChangesRef = useRef(false);
  const [isPending, startTransition] = useTransition();

  const isDataroomLink = link?.linkType === LINK_TYPE.DATAROOM_LINK;
  const isExpired = link?.expiresAt
    ? new Date(link.expiresAt) < new Date()
    : false;

  const navigationItems: NavEntry[] = useMemo(
    () => [
      {
        label: t`Overview`,
        href: getOrgLinkDetailUrl(organizationSlug, linkId, {
          tab: "overview",
        }),
        icon: <List className="h-4 w-4" />,
        active: activeTab === "overview",
      },
      {
        label: t`Analytics`,
        href: getOrgLinkDetailUrl(organizationSlug, linkId, {
          tab: "analytics",
        }),
        icon: <BarChart3 className="h-4 w-4" />,
        active: activeTab === "analytics",
      },
      {
        label: t`Invitations`,
        href: getOrgLinkDetailUrl(organizationSlug, linkId, {
          tab: "invitations",
        }),
        icon: <Mail className="h-4 w-4" />,
        active: activeTab === "invitations",
      },
    ],
    [organizationSlug, linkId, activeTab, t],
  );

  const refresh = useCallback(async () => {
    await invalidateOrgLinks(organizationSlug);
  }, [organizationSlug]);

  const saveLinkName = useCallback(
    async (nextName: string) => {
      if (!link) return;
      const trimmed = nextName.trim();
      if (trimmed === (link.name ?? "").trim()) return;

      setIsRenaming(true);
      try {
        if (!organization?.id) {
          toast.error(t`Organization not loaded`);
          return;
        }
        const result = await renameLink({
          linkId: link.id,
          organizationId: organization.id,
          name: trimmed,
        });
        if (result.success) {
          await refresh();
        } else {
          toast.error(result.error || t`Failed to rename link`);
        }
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : t`Failed to rename link`,
        );
      } finally {
        setIsRenaming(false);
      }
    },
    [link, organization, refresh, t],
  );

  const handlePreview = useCallback(() => {
    if (!link || !organization) return;
    startTransition(async () => {
      try {
        const result = await generatePreviewToken({
          linkId: link.id,
          organizationId: organization.id,
        });
        if (!result.success) {
          toast.error(result.error || t`Failed to generate preview token`);
          return;
        }
        window.open(
          buildLinkPreviewUrl(link.id, result.data.token, PUBLIC_APP_URL),
          "_blank",
          "noopener,noreferrer",
        );
      } catch (error) {
        console.error("Error generating preview token:", error);
        toast.error(t`Failed to generate preview token`);
      }
    });
  }, [link, organization, t]);

  const handleToggleActive = useCallback(
    (isActive: boolean) => {
      if (!link || !organization) return;
      startTransition(() => {
        toast.promise(
          toggleLinkActive({
            linkId: link.id,
            organizationId: organization.id,
            isActive,
          }).then(async (result) => {
            if (!result.success) {
              throw new Error(result.error || t`Failed to toggle link status`);
            }
            await refresh();
          }),
          {
            loading: isActive ? t`Activating link...` : t`Deactivating link...`,
            success: isActive
              ? t`Link activated successfully`
              : t`Link deactivated successfully`,
            error: (err) =>
              err instanceof Error
                ? err.message
                : t`Failed to toggle link status`,
          },
        );
      });
    },
    [link, organization, refresh, t],
  );

  const handleOpenAssignTags = useCallback(() => {
    if (!link) return;
    void assignTagsFlow.openSingle({
      contentType: "link",
      id: link.id,
      itemLabel: link.name?.trim() || t`Untitled Link`,
    });
  }, [assignTagsFlow, link, t]);

  return {
    organizationSlug,
    activeTab,
    organization,
    orgIsPending,
    orgError,
    link,
    linkIsPending,
    linkError,
    refresh,
    assignTagsFlow,
    advGate,
    isRenaming,
    saveLinkName,
    isInviteOpen,
    setIsInviteOpen,
    isPermissionsOpen,
    setIsPermissionsOpen,
    confirmPermsClose,
    setConfirmPermsClose,
    hasPendingPermChangesRef,
    isPending,
    isDataroomLink,
    isExpired,
    navigationItems,
    handlePreview,
    handleToggleActive,
    handleOpenAssignTags,
  };
}
