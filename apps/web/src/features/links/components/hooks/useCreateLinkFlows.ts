"use client";

import { useCallback, useState } from "react";

import { useUnsavedCloseGuard } from "@/components/common/useUnsavedCloseGuard";
import type { Link } from "@/features/links/hooks/useLinks";

interface CreateLinkFlows {
  isOpen: boolean;
  onSuccess?: (() => void) | undefined;
  closeSheet: () => void;
}

export function useCreateLinkFlows({
  isOpen,
  onSuccess,
  closeSheet,
}: CreateLinkFlows) {
  const [showPermissionsSidebar, setShowPermissionsSidebar] = useState(false);
  const [createdLinkId, setCreatedLinkId] = useState<string | null>(null);
  const [postCreateInviteLink, setPostCreateInviteLink] = useState<Link | null>(
    null,
  );
  const [pendingInvite, setPendingInvite] = useState<Link | null>(null);
  const [sendInvitationOpen, setSendInvitationOpen] = useState(false);
  const [hasPermChanges, setHasPendingPermChanges] = useState(false);

  const resolvedInvite =
    postCreateInviteLink ??
    (isOpen || showPermissionsSidebar ? null : pendingInvite);

  const clearPostCreateInviteLink = useCallback(() => {
    setPostCreateInviteLink(null);
    setPendingInvite(null);
  }, []);

  const closePermissionsFlow = useCallback(() => {
    setShowPermissionsSidebar(false);
    setHasPendingPermChanges(false);
    if (createdLinkId) {
      onSuccess?.();
    }
    closeSheet();
  }, [createdLinkId, onSuccess, closeSheet]);

  const permissionsHasChanges = useCallback(
    () => hasPermChanges,
    [hasPermChanges],
  );

  const permissionsGuard = useUnsavedCloseGuard({
    hasChanges: permissionsHasChanges,
    onClose: closePermissionsFlow,
  });

  const openPermissionsSidebar = useCallback(() => {
    setHasPendingPermChanges(false);
    setShowPermissionsSidebar(true);
  }, []);

  const finishCreateOpen = useCallback(() => {
    setShowPermissionsSidebar(false);
    setHasPendingPermChanges(false);
    setCreatedLinkId(null);
    setPostCreateInviteLink(null);
    setPendingInvite(null);
    setSendInvitationOpen(false);
  }, []);

  return {
    showPermissionsSidebar,
    setShowPermissionsSidebar,
    createdLinkId,
    setCreatedLinkId,
    postCreateInviteLink,
    setPostCreateInviteLink,
    pendingInvite,
    setPendingInvite,
    sendInvitationOpen,
    setSendInvitationOpen,
    hasPermChanges,
    setHasPendingPermChanges,
    resolvedInvite,
    clearPostCreateInviteLink,
    closePermissionsFlow,
    permissionsGuard,
    openPermissionsSidebar,
    finishCreateOpen,
  };
}
