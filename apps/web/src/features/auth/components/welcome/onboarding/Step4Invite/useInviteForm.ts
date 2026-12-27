"use client";

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  useActiveOrganization,
  useInviteMember,
  useMembers,
} from "@/features/organization";
import { useInvitations } from "@/features/sharing";

import { useMessages } from "../hooks/useMessages";

export interface InviteMember {
  id: string;
  email: string;
  /** Role id; "" = organization default role. */
  role: "" | "member" | "admin";
  status: "pending" | "sending" | "sent" | "error";
  error?: string | undefined;
}

function createInviteRow(): InviteMember {
  return {
    id: Math.random().toString(36).substring(7),
    email: "",
    role: "",
    status: "pending",
  };
}

function createDefaultInviteRows(count: number): InviteMember[] {
  return Array.from({ length: count }, createInviteRow);
}

function isActionableInvite(invite: InviteMember): boolean {
  return (
    (invite.status === "pending" || invite.status === "error") &&
    invite.email.trim().length > 0
  );
}

const INITIAL_INVITE_ROWS = 3;

export function useInviteForm({ onComplete }: { onComplete: () => void }) {
  const messages = useMessages();
  const { activeOrganization } = useActiveOrganization();
  const [invites, setInvites] = useState<InviteMember[]>(() =>
    createDefaultInviteRows(INITIAL_INVITE_ROWS),
  );
  const { inviteMember: inviteMemberAPI, isPending: isInviting } =
    useInviteMember();

  const { refetch: refetchMembers } = useMembers({
    organizationSlug: activeOrganization?.slug,
    organizationId: activeOrganization?.id,
    enabled: !!(activeOrganization?.slug || activeOrganization?.id),
  });

  const { refetch: refetchInvitations } = useInvitations({
    organizationSlug: activeOrganization?.slug,
    organizationId: activeOrganization?.id,
    enabled: !!(activeOrganization?.slug || activeOrganization?.id),
  });

  const addInviteRow = useCallback(() => {
    setInvites((prev) => [...prev, ...createDefaultInviteRows(1)]);
  }, []);

  const removeInvite = useCallback((id: string) => {
    setInvites((prev) => prev.filter((invite) => invite.id !== id));
  }, []);

  const updateInvite = useCallback(
    (id: string, updates: Partial<InviteMember>) => {
      setInvites((prev) => {
        const next = prev.map((invite) =>
          invite.id === id ? { ...invite, ...updates } : invite,
        );
        // Keep at least the initial rows; a filled last row grows the list.
        const last = next.at(-1);
        const previous = next.at(-2);
        if (last?.email.trim()) return [...next, createInviteRow()];
        if (
          next.length > INITIAL_INVITE_ROWS &&
          !last?.email.trim() &&
          !previous?.email.trim()
        ) {
          return next.slice(0, -1);
        }
        return next;
      });
    },
    [],
  );

  const sendInvite = useCallback(
    (invite: InviteMember) => {
      const emailLower = invite.email.trim().toLowerCase();

      const duplicateInvite = invites.find(
        (i) => i.id !== invite.id && i.email.toLowerCase() === emailLower,
      );
      if (duplicateInvite) {
        updateInvite(invite.id, {
          status: "error",
          error: messages.emailAlreadyInList,
        });
        return;
      }

      if (!activeOrganization?.id) {
        updateInvite(invite.id, {
          status: "error",
          error: messages.organizationNotFound,
        });
        return;
      }

      updateInvite(invite.id, { status: "sending", error: undefined });

      inviteMemberAPI({
        email: invite.email,
        role: invite.role,
        organizationId: activeOrganization.id,
        onSuccess: () => {
          updateInvite(invite.id, { status: "sent" });
          void refetchMembers();
          void refetchInvitations();
        },
        onError: (error) => {
          updateInvite(invite.id, {
            status: "error",
            error,
          });
        },
      });
    },
    [
      activeOrganization,
      invites,
      updateInvite,
      refetchMembers,
      refetchInvitations,
      inviteMemberAPI,
      messages,
    ],
  );

  const sendAllInvites = useCallback(() => {
    const actionableInvites = invites.filter(isActionableInvite);

    if (actionableInvites.length === 0) {
      onComplete();
      return;
    }

    actionableInvites.forEach(sendInvite);
  }, [invites, sendInvite, onComplete]);

  const hasActionableInvites = useMemo(
    () => invites.some(isActionableInvite),
    [invites],
  );
  const allInvitesSent = useMemo(() => {
    const filled = invites.filter((invite) => invite.email.trim());
    return (
      filled.length > 0 && filled.every((invite) => invite.status === "sent")
    );
  }, [invites]);

  const continueLabel = messages.continue;

  const autoRedirectTimerRef = useRef<NodeJS.Timeout | null>(null);
  const onAutoRedirectComplete = useEffectEvent(() => {
    onComplete();
  });

  useEffect(() => {
    if (allInvitesSent) {
      autoRedirectTimerRef.current = setTimeout(() => {
        onAutoRedirectComplete();
      }, 10000);
    } else if (autoRedirectTimerRef.current) {
      clearTimeout(autoRedirectTimerRef.current);
      autoRedirectTimerRef.current = null;
    }

    return () => {
      if (autoRedirectTimerRef.current) {
        clearTimeout(autoRedirectTimerRef.current);
        autoRedirectTimerRef.current = null;
      }
    };
  }, [allInvitesSent]);

  const handleContinueClick = useCallback(() => {
    if (autoRedirectTimerRef.current) {
      clearTimeout(autoRedirectTimerRef.current);
      autoRedirectTimerRef.current = null;
    }
    onComplete();
  }, [onComplete]);

  return {
    invites,
    isInviting,
    addInviteRow,
    removeInvite,
    updateInvite,
    sendAllInvites,
    hasActionableInvites,
    allInvitesSent,
    continueLabel,
    handleContinueClick,
    messages,
  };
}
