"use client";

import { useTransition } from "react";
import type { I18n } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { normalizeEmail } from "@hvelv/shared/lib/recipientEmails";

import { toRequestError } from "@/lib/api/clientErrors";
import { orgFetch } from "@/lib/fetcher";

export type InviteRole = "" | "member" | "admin";

interface InviteMemberInput {
  email: string;
  role: InviteRole;
}

interface InviteMemberOptions extends InviteMemberInput {
  organizationId: string;
  onSuccess?: (() => void) | undefined;
  onError?: ((error: string) => void) | undefined;
}

export interface InviteFailure {
  email: string;
  error: string;
}

interface InviteMembersOptions {
  members: InviteMemberInput[];
  organizationId: string;
  onSuccess?: (() => void) | undefined;
  onPartialError?: ((failures: InviteFailure[]) => void) | undefined;
  onError?: ((error: string) => void) | undefined;
}

const EMAIL_REQUIRED = msg`Email is required`;
const INVALID_EMAIL = msg`Please enter a valid email address`;
const ORG_NOT_FOUND = msg`Organization not found`;
const INVITE_FAILED = msg`Failed to send invitation`;
const EMAIL_SEND_FAILED = msg`Invitation created but the email could not be sent. Resend it from the members list.`;

export function isValidInviteEmail(email: string): boolean {
  return normalizeEmail(email) !== null;
}

function validateInviteInput(
  email: string,
  organizationId: string,
  i18n: I18n,
): string | null {
  if (!email.trim()) return i18n._(EMAIL_REQUIRED);
  if (!isValidInviteEmail(email)) return i18n._(INVALID_EMAIL);
  if (!organizationId) return i18n._(ORG_NOT_FOUND);
  return null;
}

async function sendInvite(
  email: string,
  role: InviteRole,
  organizationId: string,
  i18n: I18n,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const url = organizationId
      ? `/api/v1/members?organizationId=${encodeURIComponent(organizationId)}`
      : "/api/v1/members";
    const response = await orgFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(role ? { email, role } : { email }),
    });
    if (!response.ok) {
      return {
        ok: false,
        error: (await toRequestError(response, i18n._(INVITE_FAILED))).message,
      };
    }

    // 201 + warning: invitation persisted but the email send failed.
    const body = (await response.json().catch(() => null)) as {
      warning?: string | undefined;
      data?: { warning?: string | undefined } | undefined;
    } | null;
    if (
      (body?.data?.warning ?? body?.warning) ===
      "invitation_created_email_failed"
    ) {
      return { ok: false, error: i18n._(EMAIL_SEND_FAILED) };
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : i18n._(INVITE_FAILED),
    };
  }
}

export function useInviteMember() {
  const { i18n, t } = useLingui();
  const [isPending, startTransition] = useTransition();

  const inviteMember = ({
    email,
    role,
    organizationId,
    onSuccess,
    onError,
  }: InviteMemberOptions) => {
    const validationError = validateInviteInput(email, organizationId, i18n);
    if (validationError) {
      onError?.(validationError);
      return;
    }

    const trimmed = email.trim();

    startTransition(async () => {
      const result = await sendInvite(trimmed, role, organizationId, i18n);

      if (!result.ok) {
        toast.error(result.error);
        onError?.(result.error);
        return;
      }

      toast.success(t`Invitation sent to ${trimmed}`);
      onSuccess?.();
    });
  };

  const inviteMembers = ({
    members,
    organizationId,
    onSuccess,
    onPartialError,
    onError,
  }: InviteMembersOptions) => {
    if (!organizationId) {
      onError?.(t`Organization not found`);
      return;
    }

    if (members.length === 0) {
      onError?.(t`Email is required`);
      return;
    }

    for (const member of members) {
      const validationError = validateInviteInput(
        member.email,
        organizationId,
        i18n,
      );
      if (validationError) {
        onError?.(validationError);
        return;
      }
    }

    // Normalize once before the transition so the async work is pure I/O.
    const queue = members.map((member) => ({
      email: member.email.trim(),
      role: member.role,
    }));

    startTransition(async () => {
      const failures: InviteFailure[] = [];
      let successCount = 0;

      let inviteChain: Promise<void> = Promise.resolve();
      for (const member of queue) {
        inviteChain = inviteChain.then(() =>
          sendInvite(member.email, member.role, organizationId, i18n).then(
            (result) => {
              if (result.ok) {
                successCount += 1;
              } else {
                failures.push({ email: member.email, error: result.error });
              }
            },
          ),
        );
      }
      await inviteChain;

      if (successCount > 0 && failures.length === 0) {
        const firstEmail = queue[0]?.email ?? "";
        toast.success(
          successCount === 1
            ? t`Invitation sent to ${firstEmail}`
            : plural(successCount, {
                one: "# invitation sent",
                other: "# invitations sent",
              }),
        );
        onSuccess?.();
        return;
      }

      if (successCount > 0) {
        const totalInvites = queue.length;
        toast.warning(t`${successCount} of ${totalInvites} invitations sent`);
        onPartialError?.(failures);
        return;
      }

      toast.error(
        failures.length > 1
          ? plural(failures.length, {
              one: "# invitation failed",
              other: "# invitations failed",
            })
          : (failures[0]?.error ?? t`Failed to send invitation`),
      );
      onPartialError?.(failures);
    });
  };

  return {
    inviteMember,
    inviteMembers,
    isPending,
  };
}
