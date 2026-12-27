"use client";

import { useCallback, useEffect, useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { parseOrganizationId, parseUserId } from "@hvelv/shared/lib/ids";
import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { KeyRound } from "@hvelv/ui/components/icons";

import type { Member } from "@/features/organization/hooks/members/useMembers";
import {
  generateTwoFactorRecoveryCode,
  getTwoFactorRecoveryStatus,
  revokeTwoFactorRecoveryCode,
} from "@/lib/actions/twoFactorRecovery";

interface RecoveryCodeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationId: string;
  member: Member | null;
}

type RecoveryStatus = Extract<
  Awaited<ReturnType<typeof getTwoFactorRecoveryStatus>>,
  { success: true }
>["data"];

function formatExpiry(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString();
}

/** Admin-issued recovery for one member; code shown exactly once. */
export function RecoveryCodeDialog({
  open,
  onOpenChange,
  organizationId,
  member,
}: RecoveryCodeDialogProps) {
  const { t } = useLingui();
  const [status, setStatus] = useState<RecoveryStatus | null>(null);
  const [generated, setGenerated] = useState<{
    code: string;
    expiresAt: string;
  } | null>(null);
  const [isBusy, setIsBusy] = useState(true);

  const targetUserId = member?.user.id;
  const targetName = member?.user.name || member?.user.email || "";
  const generatedExpiry = formatExpiry(generated?.expiresAt ?? null);
  const pendingExpiry = formatExpiry(status?.expiresAt ?? null);

  const params = useCallback(() => {
    if (!targetUserId) return null;
    const parsedOrganizationId = parseOrganizationId(organizationId);
    const parsedUserId = parseUserId(targetUserId);
    if (!parsedOrganizationId || !parsedUserId) return null;
    return {
      organizationId: parsedOrganizationId,
      targetUserId: parsedUserId,
    };
  }, [organizationId, targetUserId]);

  const loadStatus = useCallback(async () => {
    try {
      const target = params();
      if (!target) return;
      const result = await getTwoFactorRecoveryStatus(target);
      if (!result.success) {
        toast.error(result.error);
        setStatus(null);
        return;
      }
      setStatus(result.data);
    } catch {
      toast.error(t`Could not load recovery status.`);
      setStatus(null);
    } finally {
      setIsBusy(false);
    }
  }, [params, t]);

  // Parent remounts per member/open (key prop): state starts fresh.
  useEffect(() => {
    if (!open) return;
    const ac = new AbortController();
    void (async () => {
      const target = params();
      if (!target) {
        if (!ac.signal.aborted) setIsBusy(false);
        return;
      }
      try {
        const result = await getTwoFactorRecoveryStatus(target);
        if (ac.signal.aborted) return;
        if (!result.success) {
          toast.error(result.error);
          setStatus(null);
          return;
        }
        setStatus(result.data);
      } catch {
        if (!ac.signal.aborted) {
          toast.error(t`Could not load recovery status.`);
          setStatus(null);
        }
      } finally {
        if (!ac.signal.aborted) setIsBusy(false);
      }
    })();
    return () => {
      ac.abort();
    };
  }, [open, params, t]);

  const handleGenerate = useCallback(async () => {
    const target = params();
    if (!target) return;
    setIsBusy(true);
    try {
      const result = await generateTwoFactorRecoveryCode(target);
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      setGenerated({
        code: result.data.recoveryCode,
        expiresAt: result.data.expiresAt,
      });
      setStatus({
        pending: true,
        expiresAt: result.data.expiresAt,
        twoFactorEnabled: true,
      });
      toast.success(t`Recovery code generated.`);
    } catch {
      toast.error(t`Could not generate a recovery code.`);
    } finally {
      setIsBusy(false);
    }
  }, [params, t]);

  const handleRevoke = useCallback(async () => {
    const target = params();
    if (!target) return;
    setIsBusy(true);
    try {
      const result = await revokeTwoFactorRecoveryCode(target);
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      setGenerated(null);
      await loadStatus();
    } catch {
      toast.error(t`Could not revoke the recovery code.`);
    } finally {
      setIsBusy(false);
    }
  }, [loadStatus, params, t]);

  const handleCopy = useCallback(async () => {
    if (!generated) return;
    try {
      await navigator.clipboard.writeText(generated.code);
      toast.success(t`Copied.`);
    } catch {
      toast.error(t`Could not copy.`);
    }
  }, [generated, t]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5" />
            <Trans>Two-factor recovery code</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>
              For {targetName} if they lost their authenticator and backup
              codes. Redeeming it removes their authenticator and signs out
              every session; they must set up two-factor authentication again.
            </Trans>
          </DialogDescription>
        </DialogHeader>

        {generated ? (
          <DialogSection className="space-y-3">
            <p className="bg-muted/50 rounded-md border p-3 text-center font-mono text-lg tracking-wider">
              {generated.code}
            </p>
            <p className="text-muted-foreground text-sm">
              <Trans>
                Share this code with the member over a secure channel. It works
                once and expires at {generatedExpiry}. It will not be shown
                again.
              </Trans>
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleCopy()}
              text={t`Copy code`}
            />
          </DialogSection>
        ) : status && !status.twoFactorEnabled ? (
          <DialogSection>
            <p className="text-muted-foreground text-sm">
              <Trans>
                This member has no two-factor authentication enabled, so there
                is nothing to recover.
              </Trans>
            </p>
          </DialogSection>
        ) : (
          <DialogSection>
            {status?.pending ? (
              <p className="text-muted-foreground text-sm">
                <Trans>
                  A recovery code is already pending and expires at{" "}
                  {pendingExpiry}. Generating a new code replaces it.
                </Trans>
              </p>
            ) : (
              <p className="text-muted-foreground text-sm">
                <Trans>
                  Generate a one-time recovery code valid for one hour.
                </Trans>
              </p>
            )}
          </DialogSection>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isBusy}
            text={t`Close`}
          />
          {status?.pending && !generated ? (
            <Button
              variant="ghost-destructive-subtle"
              onClick={() => void handleRevoke()}
              disabled={isBusy}
              loading={isBusy}
              text={t`Revoke code`}
            />
          ) : null}
          {!generated && status?.twoFactorEnabled ? (
            <Button
              onClick={() => void handleGenerate()}
              disabled={isBusy}
              loading={isBusy}
              text={status.pending ? t`Generate new code` : t`Generate code`}
            />
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
