"use client";

import { useCallback, useRef } from "react";
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { PUBLIC_APP_URL } from "@hvelv/shared/lib/brand";

import type { Link } from "@/features/links/hooks/useLinks";
import { buildLinkPreviewUrl } from "@/features/links/shared/viewerUrl.ts";
import { useAssignTagsFlow } from "@/features/tags";
import {
  archiveLink,
  duplicateLink,
  generatePreviewToken,
  toggleLinkActive,
} from "@/lib/actions/link";
import { invalidateOrgLinks } from "@/lib/query/invalidation";
import {
  createActionKey,
  crudMutationOptions,
  mutationKeys,
  optimisticMutationOptions,
  orgUrlFilters,
} from "@/lib/query/mutations";

interface LinksTableActionsOptions {
  organizationId: string;
  organizationSlug: string;
  startTransition: React.TransitionStartFunction;
  isArchivedView: boolean;
  assignTagsFlow: ReturnType<typeof useAssignTagsFlow>;
  setEditingLink: (link: Link | null) => void;
  setEditOpen: (open: boolean) => void;
}

export function useLinksTableActions({
  organizationId,
  organizationSlug,
  startTransition,
  isArchivedView,
  assignTagsFlow,
  setEditingLink,
  setEditOpen,
}: LinksTableActionsOptions) {
  const { t } = useLingui();
  const queryClient = useQueryClient();
  // One key per intent: a double click must not leave two copies behind.
  const duplicateKeys = useRef(new Map<string, string>());
  const duplicateMutation = useMutation(
    // eslint-disable-next-line react-hooks/refs -- mutationFn closure captures the idempotency-key ref by design
    crudMutationOptions({
      mutationKey: mutationKeys.links(organizationSlug, "duplicate"),
      mutationFn: async (linkId: string) => {
        const key = duplicateKeys.current.get(linkId) ?? createActionKey();
        duplicateKeys.current.set(linkId, key);
        const result = await duplicateLink({
          linkId,
          organizationId,
          idempotencyKey: key,
        });
        if (result.success) {
          duplicateKeys.current.delete(linkId);
        }
        if (!result.success) {
          throw new Error(result.error || t`Failed to duplicate link`);
        }
        return result;
      },
      invalidate: () => invalidateOrgLinks(organizationSlug),
    }),
  );
  const archiveMutation = useMutation(
    crudMutationOptions({
      mutationKey: mutationKeys.links(organizationSlug, "archive"),
      mutationFn: async ({
        linkId,
        isArchived,
      }: {
        linkId: string;
        isArchived: boolean;
      }) => {
        const result = await archiveLink({
          linkId,
          organizationId,
          isArchived,
        });
        if (!result.success) {
          throw new Error(result.error || t`Failed to archive link`);
        }
        return result;
      },
      invalidate: () => invalidateOrgLinks(organizationSlug),
    }),
  );
  const toggleActiveMutation = useMutation(
    optimisticMutationOptions({
      mutationKey: mutationKeys.links(organizationSlug, "toggle-active"),
      mutationFn: async ({
        linkId,
        isActive,
      }: {
        linkId: string;
        isActive: boolean;
      }) => {
        const result = await toggleLinkActive({
          linkId,
          organizationId,
          isActive,
        });
        if (!result.success) {
          throw new Error(result.error || t`Failed to toggle link status`);
        }
        return result;
      },
      queryClient,
      queryFilters: orgUrlFilters("/api/v1/links", organizationSlug),
      update: (current, variables) => {
        const data = current as
          { links?: Link[] | undefined; [key: string]: unknown } | undefined;
        if (!data?.links) return current;
        return {
          ...data,
          links: data.links.map((link) =>
            link.id === variables.linkId
              ? { ...link, isActive: variables.isActive }
              : link,
          ),
        };
      },
      invalidate: () => invalidateOrgLinks(organizationSlug, queryClient),
    }),
  );

  const { mutateAsync: duplicateMutateAsync } = duplicateMutation;
  const { mutateAsync: archiveMutateAsync } = archiveMutation;
  const { mutateAsync: toggleActiveMutateAsync } = toggleActiveMutation;

  const handlePreview = useCallback(
    async (link: Link) => {
      startTransition(async () => {
        try {
          const result = await generatePreviewToken({
            linkId: link.id,
            organizationId,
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
    },
    [organizationId, startTransition, t],
  );

  const handleEdit = useCallback(
    (link: Link) => {
      setEditingLink(link);
      setEditOpen(true);
    },
    [setEditingLink, setEditOpen],
  );

  const handleDuplicate = useCallback(
    (linkId: string) => {
      const duplicatePromise = duplicateMutateAsync(linkId);

      toast.promise(duplicatePromise, {
        loading: t`Duplicating link...`,
        success: t`Link duplicated successfully`,
        error: (err) =>
          err instanceof Error ? err.message : t`Failed to duplicate link`,
      });
    },
    [duplicateMutateAsync, t],
  );

  const handleEditClose = useCallback(() => {
    setEditOpen(false);
    setEditingLink(null);
  }, [setEditOpen, setEditingLink]);

  const handleSuccess = useCallback(() => {
    invalidateOrgLinks(organizationSlug).catch((error: unknown) => {
      console.error("Failed to refresh links after success:", error);
    });
  }, [organizationSlug]);

  const handleArchive = useCallback(
    (link: Link) => {
      const shouldArchive = !isArchivedView;

      const archivePromise = archiveMutateAsync({
        linkId: link.id,
        isArchived: shouldArchive,
      });

      toast.promise(archivePromise, {
        loading: shouldArchive ? t`Archiving link...` : t`Unarchiving link...`,
        success: shouldArchive
          ? t`Link archived successfully`
          : t`Link unarchived successfully`,
        error: (err) =>
          err instanceof Error ? err.message : t`Failed to archive link`,
      });
    },
    [archiveMutateAsync, isArchivedView, t],
  );

  const handleToggleActive = useCallback(
    (link: Link, isActive: boolean) => {
      const togglePromise = toggleActiveMutateAsync({
        linkId: link.id,
        isActive,
      });

      toast.promise(togglePromise, {
        loading: isActive ? t`Activating link...` : t`Deactivating link...`,
        success: isActive
          ? t`Link activated successfully`
          : t`Link deactivated successfully`,
        error: (err) =>
          err instanceof Error ? err.message : t`Failed to toggle link status`,
      });
    },
    [t, toggleActiveMutateAsync],
  );

  const handleSingleLinkAssignTags = useCallback(
    (link: Link) => {
      void assignTagsFlow.openSingle({
        contentType: "link",
        id: link.id,
        itemLabel: link.name?.trim() || t`Untitled link`,
      });
    },
    [assignTagsFlow, t],
  );

  const handleBulkAssignTagsClick = useCallback(
    (selected: Link[]) => {
      assignTagsFlow.openBulk({
        targets: selected.map((link) => ({
          contentType: "link" as const,
          id: link.id,
        })),
        countLabel: "link",
      });
    },
    [assignTagsFlow],
  );

  return {
    handlePreview,
    handleEdit,
    handleDuplicate,
    handleEditClose,
    handleSuccess,
    handleArchive,
    handleToggleActive,
    handleSingleLinkAssignTags,
    handleBulkAssignTagsClick,
  };
}

export type LinksTableActionsApi = ReturnType<typeof useLinksTableActions>;
