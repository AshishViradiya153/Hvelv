"use client";

import { useMemo, useRef, useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";
import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { ArrowRightLeft } from "@hvelv/ui/components/icons";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import { DialogConfirmFooter } from "@/components/common/utils/DialogConfirmFooter";
import type { Member } from "@/features/organization/hooks/members/useMembers";
import { readRestErrorBody } from "@/lib/api/clientErrors";
import { fetcherSchema, orgFetch } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";

interface OwnedContentSummary {
  documents: number;
  folders: number;
  datarooms: number;
  dataroom_folders: number;
  total: number;
}

const ownedContentSummarySchema = z.object({
  documents: z.number(),
  folders: z.number(),
  datarooms: z.number(),
  dataroom_folders: z.number(),
  total: z.number(),
});

interface RemoveMemberDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: Member | null;
  members: Member[];
  organizationId: string;
  isPending: boolean;
  isRemovingSelf: boolean;
  onConfirm: (member: Member) => void;
}

export function RemoveMemberDialog({
  open,
  onOpenChange,
  member,
  members,
  organizationId,
  isPending,
  isRemovingSelf,
  onConfirm,
}: RemoveMemberDialogProps) {
  const { t } = useLingui();
  const displayName = member?.user.name || member?.user.email || "";
  const [transferTargetId, setTransferTargetId] = useState<string>("");
  const [transferring, setTransferring] = useState(false);

  const transferKeyRef = useRef<{ intent: string; key: string } | null>(null);

  const summaryKey = `${open}|${member?.id ?? ""}|${isRemovingSelf}`;
  const [prevSummaryKey, setPrevSummaryKey] = useState(summaryKey);
  if (summaryKey !== prevSummaryKey) {
    setPrevSummaryKey(summaryKey);
    setTransferTargetId("");
  }

  const {
    data: summary = null,
    isPending: summaryLoading,
    isError: summaryError,
  } = useQuery(
    apiQueryOptions<OwnedContentSummary | null>(
      open && member && !isRemovingSelf
        ? orgDataKey(
            `/api/v1/members/${member.id}/content?organizationId=${encodeURIComponent(organizationId)}`,
            undefined,
            organizationId,
          )
        : null,
      "hooks/members/RemoveMemberDialog:summary",
      (url, init) =>
        fetcherSchema(
          url,
          z
            .object({ data: ownedContentSummarySchema })
            .transform((v) => v.data),
          init,
        ),
    ),
  );

  const transferTargets = useMemo(
    () =>
      members.filter(
        (candidate) =>
          candidate.id !== member?.id && candidate.role !== "owner",
      ),
    [members, member?.id],
  );

  const hasOwnedContent = (summary?.total ?? 0) > 0;

  const handleTransferAndRemove = async () => {
    if (!member || !transferTargetId || transferring) return;

    const intent = `${member.id}:${transferTargetId}`;
    if (transferKeyRef.current?.intent !== intent) {
      transferKeyRef.current = { intent, key: crypto.randomUUID() };
    }
    setTransferring(true);
    try {
      const res = await orgFetch(
        `/api/v1/members/${member.id}/content?organizationId=${encodeURIComponent(organizationId)}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": transferKeyRef.current.key,
          },
          body: JSON.stringify({ targetMemberId: transferTargetId }),
        },
      );
      if (!res.ok) {
        const body: unknown = await res.json().catch(() => null);
        toast.error(
          readRestErrorBody(body, res.status, t`Transfer failed`).message,
        );
        return;
      }
      transferKeyRef.current = null;
      toast.success(t`Content transferred`);
      onConfirm(member);
    } catch {
      toast.error(t`Transfer failed`);
    } finally {
      setTransferring(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isRemovingSelf ? (
              <Trans>Leave Organization</Trans>
            ) : (
              <Trans>Remove Member</Trans>
            )}
          </DialogTitle>
        </DialogHeader>
        <DialogSection className="space-y-3">
          <DialogDescription className="text-muted-foreground">
            {isRemovingSelf ? (
              <Trans>
                You&apos;re about to leave this organization. You will lose
                access to all organization resources. This action cannot be
                undone.
              </Trans>
            ) : (
              t`Are you sure you want to remove ${displayName} from this organization? They will lose access to all organization resources. This action cannot be undone.`
            )}
          </DialogDescription>

          {!isRemovingSelf && summaryLoading ? (
            <p className="text-muted-foreground text-xs">
              <Trans>Checking owned content…</Trans>
            </p>
          ) : null}

          {!isRemovingSelf && summaryError ? (
            <div className="border-border bg-muted/50 rounded-md border px-3 py-2 text-xs">
              <p className="text-foreground font-medium">
                <Trans>
                  Couldn&apos;t check the member&apos;s owned content.
                </Trans>
              </p>
              <p className="text-muted-foreground mt-1">
                <Trans>
                  Removing now may strand their documents. Transfer the content
                  first, or retry the check.
                </Trans>
              </p>
            </div>
          ) : null}

          {!isRemovingSelf && hasOwnedContent && summary ? (
            <div className="bg-muted/50 border-border rounded-md border px-2.5 py-2 text-xs">
              <p className="text-foreground font-medium">
                <Trans>This member owns organization content:</Trans>
              </p>
              <ul className="text-muted-foreground mt-1 space-y-0.5">
                {(() => {
                  const docs = summary.documents;
                  const folders = summary.folders;
                  const rooms = summary.datarooms;
                  const roomFolders = summary.dataroom_folders;
                  return (
                    <>
                      {docs > 0 ? (
                        <li>
                          <Trans>{docs} documents</Trans>
                        </li>
                      ) : null}
                      {folders > 0 ? (
                        <li>
                          <Trans>{folders} folders</Trans>
                        </li>
                      ) : null}
                      {rooms > 0 ? (
                        <li>
                          <Trans>{rooms} data rooms</Trans>
                        </li>
                      ) : null}
                      {roomFolders > 0 ? (
                        <li>
                          <Trans>{roomFolders} room folders</Trans>
                        </li>
                      ) : null}
                    </>
                  );
                })()}
              </ul>

              {transferTargets.length > 0 ? (
                <div className="mt-2 space-y-1.5">
                  <DropdownSelect
                    value={transferTargetId || null}
                    placeholder={t`Transfer content to…`}
                    options={transferTargets.map((target) => ({
                      value: target.id,
                      label:
                        target.user.name || target.user.email || target.user.id,
                    }))}
                    onValueChange={(value) => setTransferTargetId(value ?? "")}
                  />
                  <Button
                    type="button"
                    variant="outline-destructive"
                    size="sm"
                    className="w-full"
                    disabled={!transferTargetId || transferring || isPending}
                    loading={transferring}
                    onClick={handleTransferAndRemove}
                    icon={<ArrowRightLeft className="h-4 w-4" />}
                    text={t`Transfer & Remove`}
                  />
                </div>
              ) : (
                <p className="text-destructive mt-1.5">
                  <Trans>
                    No other member can receive this content. Promote a member
                    first.
                  </Trans>
                </p>
              )}
            </div>
          ) : null}
        </DialogSection>
        <DialogConfirmFooter
          onCancel={() => onOpenChange(false)}
          onConfirm={() => {
            if (member) onConfirm(member);
          }}
          isBusy={isPending}
          confirmDisabled={summaryError && !isRemovingSelf}
          confirmText={isRemovingSelf ? t`Leave` : t`Remove`}
          busyText={isRemovingSelf ? t`Leaving` : t`Removing`}
        />
      </DialogContent>
    </Dialog>
  );
}
