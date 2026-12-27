"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import type { LinkPermissions } from "@/features/sharing";
import {
  clearLinkPermissions,
  updateLinkPermissions,
} from "@/lib/actions/linkPerms";
import { invalidateOrgLinks } from "@/lib/query/invalidation";

import type { ItemPermission } from "./types";

interface LinkPermissionActionsArgs {
  linkId: string;
  organizationId: string;
  organizationSlug: string;
  pendingChanges: ItemPermission;
  setPendingChanges: React.Dispatch<React.SetStateAction<ItemPermission>>;
  setTreeViewOverride: (override: "derive" | "tree" | "default") => void;
  onSaved?: (() => void) | undefined;
  onPendingChangesChange?: ((hasPendingChanges: boolean) => void) | undefined;
  refetch: (opts?: {
    revalidate?: boolean | undefined;
  }) => Promise<LinkPermissions | undefined>;
}

export function useLinkPermissionActions({
  linkId,
  organizationId,
  organizationSlug,
  pendingChanges,
  setPendingChanges,
  setTreeViewOverride,
  onSaved,
  onPendingChangesChange,
  refetch,
}: LinkPermissionActionsArgs) {
  const { t } = useLingui();
  const [isSaving, setIsSaving] = useState(false);
  // Mirror of the controlled prop, synced at commit time so a completing
  // save sees entries changed during its flight.
  const pendingRef = useRef(pendingChanges);
  useLayoutEffect(() => {
    pendingRef.current = pendingChanges;
  }, [pendingChanges]);
  const [isResetting, setIsResetting] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);

  async function confirmResetPermissions(): Promise<{
    success: boolean;
    error?: string | undefined;
  }> {
    const submittedAtReset = pendingRef.current;
    setIsResetting(true);
    try {
      const result = await clearLinkPermissions({
        organizationId,
        linkId,
      });

      if (!result.success) {
        return {
          success: false,
          error: result.error || t`Failed to reset permissions`,
        };
      }

      // Keep toggles made during the reset flight (value changed since
      // reset started); untouched pending entries are cleared by reset.
      const nextAfterReset = { ...pendingRef.current };
      for (const [itemId, submitted] of Object.entries(submittedAtReset)) {
        const current = nextAfterReset[itemId];
        if (
          current &&
          current.view === submitted.view &&
          current.download === submitted.download &&
          current.itemType === submitted.itemType
        ) {
          delete nextAfterReset[itemId];
        }
      }
      setPendingChanges(nextAfterReset);
      onPendingChangesChange?.(Object.keys(nextAfterReset).length > 0);
      await refetch();
      await invalidateOrgLinks(organizationSlug);
      setTreeViewOverride("default");
      toast.success(t`Permissions reset to view-only`);
      // Toggles made during the flight stay pending: keep the sheet open.
      if (Object.keys(nextAfterReset).length === 0) onSaved?.();
      return { success: true };
    } catch (error) {
      console.error("Error resetting permissions:", error);
      return {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : t`Failed to reset permissions. Please try again.`,
      };
    } finally {
      setIsResetting(false);
    }
  }

  async function saveChanges() {
    if (Object.keys(pendingChanges).length === 0) return;

    setIsSaving(true);
    // Pending toggles only: materializing the whole tree on first save
    // wrote untouched defaults (and child-derived folder flags) as stored
    // rows, which then overrode later inheritance.
    const permissionsToUpdate: Array<{
      documentId?: string | undefined;
      folderId?: string | undefined;
      canView: boolean;
      canDownload: boolean;
    }> = [];

    Object.entries(pendingChanges).forEach(
      ([itemId, perm]: [string, ItemPermission[string]]) => {
        if (perm.itemType === "folder") {
          permissionsToUpdate.push({
            folderId: itemId,
            canView: perm.view,
            canDownload: perm.download,
          });
        } else {
          permissionsToUpdate.push({
            documentId: itemId,
            canView: perm.view,
            canDownload: perm.download,
          });
        }
      },
    );

    try {
      const result = await updateLinkPermissions({
        organizationId,
        linkId,
        permissions: permissionsToUpdate,
      });

      if (result.success) {
        // Clear only submitted entries that still match: toggles made
        // during the flight stay pending instead of being discarded.
        const next = { ...pendingRef.current };
        for (const [itemId, submitted] of Object.entries(pendingChanges)) {
          const current = next[itemId];
          if (
            current &&
            current.view === submitted.view &&
            current.download === submitted.download &&
            current.itemType === submitted.itemType
          ) {
            delete next[itemId];
          }
        }
        setPendingChanges(next);
        onPendingChangesChange?.(Object.keys(next).length > 0);
        // Refresh failures must not resurrect as save failures: the
        // write already committed. Log and still report success.
        try {
          await refetch();
          await invalidateOrgLinks(organizationSlug);
        } catch (error) {
          console.error("Permissions saved but refresh failed:", error);
        }
        toast.success(t`Permissions updated successfully`);
        if (Object.keys(next).length === 0) onSaved?.();
      } else {
        throw new Error(result.error || t`Failed to save permissions`);
      }
    } catch (error) {
      console.error("Error saving permissions:", error);
      toast.error(
        error instanceof Error
          ? error.message
          : t`Failed to update permissions. Please try again.`,
      );
    } finally {
      setIsSaving(false);
    }
  }

  return {
    isSaving,
    isResetting,
    isResetConfirmOpen,
    setIsResetConfirmOpen,
    saveChanges,
    confirmResetPermissions,
  };
}
