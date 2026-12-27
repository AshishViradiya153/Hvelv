"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

import type { MemberRole } from "@hvelv/db/enums";
import { ORGS_QUERY_KEY } from "@hvelv/shared/lib/orgSlugResolution";

import { refreshSession } from "@/features/auth";
import type { Member } from "@/features/organization/hooks/members/useMembers";
import { useOrg } from "@/features/organization/hooks/org/directory/useOrg";
import { transferOrgOwnership } from "@/lib/actions/org";
import { toRequestError } from "@/lib/api/clientErrors";
import { orgFetch } from "@/lib/fetcher";
import {
  invalidateKey,
  invalidateMembersInvites,
  invalidateOrgUrls,
} from "@/lib/query/invalidation";
import { crudMutationOptions, mutationKeys } from "@/lib/query/mutations";

import { useBulkMemberActions } from "./useBulkMemberActions";

interface MemberActionsProps {
  organizationId: string;
  organizationSlug: string;
  onMutate?: (() => void) | undefined;
  currentUserRole?: MemberRole | null | undefined;
  currentUserEmail?: string | null | undefined;
}

export function useMemberActions({
  organizationId,
  organizationSlug,
  onMutate,
  currentUserRole,
  currentUserEmail,
}: MemberActionsProps) {
  const { t } = useLingui();
  const router = useRouter();
  const [isRemoveOpen, setRemoveOpen] = useState(false);
  const [isTransferOpen, setTransferOpen] = useState(false);
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [transferTarget, setTransferTarget] = useState<Member | null>(null);

  const memberUrl = useCallback(
    (memberId: string) =>
      `/api/v1/members/${encodeURIComponent(memberId)}?organizationId=${encodeURIComponent(organizationId)}`,
    [organizationId],
  );

  // A role change downgrades keys, and a transfer/remove reassigns content
  // trees, so both sides need to go stale together.
  const invalidateMembers = useCallback(
    () =>
      Promise.all([
        invalidateMembersInvites(organizationSlug).catch(() => undefined),
        invalidateOrgUrls(
          [
            "/api/v1/content",
            "/api/v1/documents",
            "/api/v1/datarooms",
            "/api/v1/folders",
            "/api/v1/api-keys",
            "/api/billing",
          ],
          organizationSlug,
        ).catch(() => undefined),
      ]),
    [organizationSlug],
  );

  const bulk = useBulkMemberActions({
    organizationSlug,
    memberUrl,
    invalidateMembers,
    currentUserEmail,
    onMutate,
  });

  const updateRoleMutation = useMutation(
    crudMutationOptions({
      mutationKey: mutationKeys.members(organizationSlug, "update-role"),
      mutationFn: async ({
        memberId,
        role,
      }: {
        memberId: string;
        role: string;
      }) => {
        const response = await orgFetch(memberUrl(memberId), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role }),
        });
        if (!response.ok) {
          throw await toRequestError(response, t`Failed to update role`);
        }
      },
      invalidate: invalidateMembers,
    }),
  );

  const removeMemberMutation = useMutation(
    crudMutationOptions({
      mutationKey: mutationKeys.members(organizationSlug, "remove"),
      mutationFn: async (memberId: string) => {
        const response = await orgFetch(memberUrl(memberId), {
          method: "DELETE",
        });
        if (!response.ok) {
          throw await toRequestError(response, t`Failed to remove member`);
        }
      },
      invalidate: invalidateMembers,
    }),
  );

  const transferOwnershipMutation = useMutation(
    crudMutationOptions({
      mutationKey: mutationKeys.members(organizationSlug, "transfer-ownership"),
      mutationFn: async (newOwnerMemberId: string) => {
        const result = await transferOrgOwnership({
          organizationId,
          newOwnerMemberId,
        });
        if (!result.success) {
          throw new Error(result.error || t`Failed to transfer ownership`);
        }
        return result;
      },
      invalidate: invalidateMembers,
    }),
  );

  const org = useOrg();
  const isOwnerRole =
    org.organization?.userRole === "owner" || currentUserRole === "owner";
  const canManageRoles = org.can("admin");
  const canRemoveMembers = org.can("admin");

  const { mutateAsync: updateRole } = updateRoleMutation;
  const { mutateAsync: removeMember } = removeMemberMutation;
  const { mutateAsync: transferOwnership } = transferOwnershipMutation;

  const handleRemoveClick = useCallback((member: Member) => {
    setSelectedMember(member);
    setRemoveOpen(true);
  }, []);

  const handleUpdateRole = useCallback(
    async (member: Member, role: "member" | "admin") => {
      if (!canManageRoles) {
        toast.error(t`You don't have permission to update roles`);
        return;
      }

      const currentRole = member.role;
      if (currentRole === "owner") {
        toast.error(t`Cannot change owner role`);
        return;
      }
      if (currentUserEmail === member.user.email) {
        toast.error(t`You cannot change your own role`);
        return;
      }

      try {
        await updateRole({
          memberId: member.id,
          role,
        });
        toast.success(t`Role updated successfully`);
        onMutate?.();
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : t`Failed to update role`,
        );
      }
    },
    [canManageRoles, currentUserEmail, onMutate, t, updateRole],
  );

  const handleTransferClick = useCallback((member: Member) => {
    setTransferTarget(member);
    setTransferOpen(true);
  }, []);

  const handleTransferOwnership = useCallback(async () => {
    if (!transferTarget || !isOwnerRole) return;

    try {
      await transferOwnership(transferTarget.id);
      toast.success(t`Ownership transferred successfully`);
      setTransferOpen(false);
      setTransferTarget(null);
      onMutate?.();
      // Owner's own role is RSC-derived, so the shell must re-read it.
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t`Failed to transfer ownership`,
      );
    }
  }, [isOwnerRole, onMutate, router, t, transferOwnership, transferTarget]);

  const handleRemove = useCallback(
    async (member: Member) => {
      if (!canRemoveMembers && currentUserEmail !== member.user.email) {
        toast.error(t`You don't have permission to remove members`);
        return;
      }

      const currentRole = member.role;
      if (currentRole === "owner") {
        toast.error(t`Cannot remove owner`);
        return;
      }

      const isSelfRemoval = currentUserEmail === member.user.email;

      try {
        await removeMember(member.id);

        if (isSelfRemoval) {
          await refreshSession();
          await Promise.all([
            invalidateKey(ORGS_QUERY_KEY),
            invalidateOrgUrls("/api/organization", organizationSlug),
          ]);
          toast.success(t`You have left the organization`);
          router.push("/organizations");
          return;
        }

        toast.success(t`Member removed`);
        onMutate?.();
        setRemoveOpen(false);
        setSelectedMember(null);
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : t`Failed to remove member`,
        );
      }
    },
    [
      canRemoveMembers,
      currentUserEmail,
      onMutate,
      organizationSlug,
      removeMember,
      router,
      t,
    ],
  );

  return {
    isOwnerRole,
    canEditRole: canManageRoles,
    canRemoveMembers,
    isPending:
      updateRoleMutation.isPending ||
      removeMemberMutation.isPending ||
      bulk.isBulkRemovePending ||
      transferOwnershipMutation.isPending,
    isRemoveOpen,
    setRemoveOpen,
    isTransferOpen,
    setTransferOpen,
    selectedMember,
    setSelectedMember,
    transferTarget,
    setTransferTarget,
    handleRemoveClick,
    handleUpdateRole,
    handleTransferClick,
    handleTransferOwnership,
    handleRemove,
    ...bulk,
  };
}
