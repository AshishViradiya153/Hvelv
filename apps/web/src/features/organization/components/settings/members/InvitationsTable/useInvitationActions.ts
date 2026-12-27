"use client";

import { useCallback, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

import { refreshSession } from "@/features/auth";
import type { Invitation } from "@/features/sharing";
import { readRestErrorBody } from "@/lib/api/clientErrors";
import { orgFetch } from "@/lib/fetcher";
import { invalidateMembersInvites } from "@/lib/query/invalidation";
import { crudMutationOptions, mutationKeys } from "@/lib/query/mutations";

import { useBulkInvitationActions } from "./useBulkInvitationActions";

interface InvitationActionsOptions {
  organizationSlug: string;
  isIncoming: boolean;
  canManageRoles: boolean;
  afterMutation: () => void;
}

export function useInvitationActions({
  organizationSlug,
  isIncoming,
  canManageRoles,
  afterMutation,
}: InvitationActionsOptions) {
  const { t } = useLingui();
  const router = useRouter();
  const [isRolePending, startRoleTransition] = useTransition();
  const [isAcceptPending, setIsAcceptPending] = useState(false);
  const [isDeclinePending, setIsDeclinePending] = useState(false);
  const [selectedInvitation, setSelectedInvitation] =
    useState<Invitation | null>(null);
  const [isCancelOpen, setCancelOpen] = useState(false);
  const [isDeclineOpen, setDeclineOpen] = useState(false);
  const bulk = useBulkInvitationActions({ isIncoming, afterMutation });

  const cancelMutation = useMutation(
    crudMutationOptions({
      mutationKey: mutationKeys.members(organizationSlug, "cancel-invitation"),
      mutationFn: async (invitationId: string) => {
        const response = await orgFetch(
          `/api/v1/invitations/${encodeURIComponent(invitationId)}/cancel`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Idempotency-Key": crypto.randomUUID(),
            },
            body: JSON.stringify({ invitationId }),
          },
        );
        if (!response.ok) {
          throw new Error(t`Failed to cancel invitation`);
        }
        return { data: { status: "cancelled" } };
      },
      invalidate: () => invalidateMembersInvites(organizationSlug),
    }),
  );

  const { mutateAsync: cancelMutateAsync } = cancelMutation;

  const handleUpdateRole = useCallback(
    (invitation: Invitation, role: "member" | "admin") => {
      if (!canManageRoles || isIncoming) {
        toast.error(t`You don't have permission to update roles`);
        return;
      }

      if (invitation.role === role) return;

      startRoleTransition(async () => {
        try {
          const response = await orgFetch(
            `/api/v1/invitations/${encodeURIComponent(invitation.id)}/role`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ invitationId: invitation.id, role }),
            },
          );

          if (!response.ok) {
            const body: unknown = await response.json().catch(() => null);
            throw new Error(
              readRestErrorBody(body, response.status, t`Failed to update role`)
                .message,
            );
          }

          toast.success(t`Role updated successfully`);
          afterMutation();
        } catch (err) {
          toast.error(
            err instanceof Error ? err.message : t`Failed to update role`,
          );
        }
      });
    },
    [canManageRoles, isIncoming, afterMutation, t],
  );

  const handleCancelClick = useCallback((invitation: Invitation) => {
    setSelectedInvitation(invitation);
    setCancelOpen(true);
  }, []);

  const handleCancel = useCallback(() => {
    if (!selectedInvitation) return;

    const promise = cancelMutateAsync(selectedInvitation.id).then((result) => {
      setCancelOpen(false);
      setSelectedInvitation(null);
      afterMutation();
      return result;
    });

    toast.promise(promise, {
      loading: t`Cancelling invitation`,
      success: t`Invitation cancelled`,
      error: (err) =>
        err instanceof Error ? err.message : t`Failed to cancel invitation`,
    });
  }, [selectedInvitation, afterMutation, cancelMutateAsync, t]);

  const handleAccept = useCallback(
    async (invitation: Invitation) => {
      if (!invitation.organization?.slug) return;

      const organizationSlug = invitation.organization.slug;
      setIsAcceptPending(true);

      const promise = orgFetch(`/api/invitations/accept`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          invitationId: invitation.id,
        }),
      })
        .then(async (response) => {
          if (!response.ok) {
            const data: unknown = await response.json().catch(() => null);
            throw new Error(
              readRestErrorBody(
                data,
                response.status,
                t`Failed to accept invitation`,
              ).message,
            );
          }
          await refreshSession();
          afterMutation();
          router.replace(`/organization/${organizationSlug}`);
        })
        .finally(() => {
          setIsAcceptPending(false);
        });

      toast.promise(promise, {
        loading: t`Accepting invitation...`,
        success: t`You now are a part of this organization!`,
        error: (err) =>
          err instanceof Error ? err.message : t`Failed to accept invitation`,
      });
    },
    [afterMutation, router, t],
  );

  const handleDeclineClick = useCallback((invitation: Invitation) => {
    setSelectedInvitation(invitation);
    setDeclineOpen(true);
  }, []);

  const handleDecline = useCallback(() => {
    if (!selectedInvitation?.organization?.slug) return;
    setIsDeclinePending(true);
    const promise = orgFetch(`/api/invitations/decline`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      credentials: "include",
      body: JSON.stringify({
        invitationId: selectedInvitation.id,
      }),
    })
      .then(async (response) => {
        if (!response.ok) {
          const data: unknown = await response.json().catch(() => null);
          throw new Error(
            readRestErrorBody(
              data,
              response.status,
              t`Failed to decline invitation`,
            ).message,
          );
        }
        setDeclineOpen(false);
        setSelectedInvitation(null);
        afterMutation();
      })
      .finally(() => {
        setIsDeclinePending(false);
      });

    toast.promise(promise, {
      loading: t`Declining invitation...`,
      success: t`Invitation declined`,
      error: (err) =>
        err instanceof Error ? err.message : t`Failed to decline invitation`,
    });
  }, [selectedInvitation, afterMutation, t]);

  return {
    ...bulk,
    isRolePending,
    isCancelPending: cancelMutation.isPending,
    isAcceptPending,
    isDeclinePending,
    isCancelOpen,
    isDeclineOpen,
    selectedInvitation,
    setSelectedInvitation,
    setCancelOpen,
    setDeclineOpen,
    handleUpdateRole,
    handleCancelClick,
    handleCancel,
    handleAccept,
    handleDeclineClick,
    handleDecline,
  };
}
