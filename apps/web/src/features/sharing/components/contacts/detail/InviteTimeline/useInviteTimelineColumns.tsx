"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";

import type { TrMsg } from "@hvelv/shared/lib/i18n/msgTr";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { Database, FileText } from "@hvelv/ui/components/icons";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import type { AdvancedGate } from "@/features/billing";
import { RecipientActions } from "@/features/sharing/components/invitations/RecipientActions";
import {
  createRecipientDateColumn,
  createRecipientStatusColumn,
  resendCountColumn,
} from "@/features/sharing/components/invitations/recipientColumns";
import { useRecipientLabels } from "@/features/sharing/components/invitations/useRecipientStatusLabels";
import type { InviteContext } from "@/features/sharing/shared/invitations/shared.ts";

import type { InviteRow, PendingAction } from "./useInviteTimeline";

type RecipientStatusLabels = ReturnType<typeof useRecipientLabels>;

function ContentIcon({ linkTypeContext }: { linkTypeContext: InviteContext }) {
  if (linkTypeContext === "DATAROOM") {
    return <Database className="text-muted-foreground h-4 w-4 shrink-0" />;
  }
  return <FileText className="text-muted-foreground h-4 w-4 shrink-0" />;
}

export interface InviteTimelineColumnsApi {
  invitations: InviteRow[];
  inviteGate: AdvancedGate;
  busyRecipientId: string | null;
  recipientStatusLabels: RecipientStatusLabels;
  setPendingAction: (action: PendingAction | null) => void;
  setDeleteRecipientId: (id: string | null) => void;
}

export function useInviteTimelineColumns(
  api: InviteTimelineColumnsApi,
): ColumnDef<InviteRow>[] {
  const { t, i18n } = useLingui();
  const translate = React.useCallback<TrMsg>(
    (descriptor) => i18n._(descriptor),
    [i18n],
  );

  return React.useMemo<ColumnDef<InviteRow>[]>(
    () => [
      {
        id: "contentName",
        accessorFn: (row) => row.campaign.link.contentName,
        size: 240,
        minSize: 180,
        maxSize: 320,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Content`} />
        ),
        cell: ({ row }) => (
          <div className="flex min-w-0 items-center gap-2">
            <ContentIcon
              linkTypeContext={row.original.campaign.linkTypeContext}
            />
            <span className="text-foreground min-w-0 text-sm font-medium">
              <ScrollText>{row.original.campaign.link.contentName}</ScrollText>
            </span>
          </div>
        ),
        enableColumnFilter: true,
        meta: {
          label: t`Content`,
          variant: "text" as const,
          placeholder: t`Search content...`,
        },
      },
      createRecipientStatusColumn<InviteRow>(
        api.recipientStatusLabels,
        translate,
      ),
      createRecipientDateColumn<InviteRow>("lastSentAt", translate),
      createRecipientDateColumn<InviteRow>("firstViewedAt", translate),
      resendCountColumn<InviteRow>(translate),
      {
        id: "actions",
        meta: { align: "right" },
        size: 148,
        minSize: 148,
        maxSize: 168,
        header: () => <span className="sr-only">{t`Actions`}</span>,
        cell: ({ row }) => (
          <RecipientActions
            recipientId={row.original.id}
            status={row.original.status}
            campaignStatus={row.original.campaign.status}
            sentAt={row.original.sentAt}
            lastResentAt={row.original.lastResentAt}
            firstViewedAt={row.original.firstViewedAt}
            busyRecipientId={api.busyRecipientId}
            onRemind={(recipientId) => {
              api.inviteGate.guard(() => {
                const invitation = api.invitations.find(
                  (row) => row.id === recipientId,
                );
                if (!invitation) return;
                api.setPendingAction({
                  kind: "remind",
                  recipientId,
                  contentName: invitation.campaign.link.contentName,
                });
              });
            }}
            onResend={(recipientId) => {
              api.inviteGate.guard(() => {
                const invitation = api.invitations.find(
                  (row) => row.id === recipientId,
                );
                if (!invitation) return;
                api.setPendingAction({
                  kind: "resend",
                  recipientId,
                  contentName: invitation.campaign.link.contentName,
                });
              });
            }}
            onRevoke={(recipientId) => {
              const invitation = api.invitations.find(
                (row) => row.id === recipientId,
              );
              if (!invitation) return;
              api.setPendingAction({
                kind: "revoke",
                recipientId,
                contentName: invitation.campaign.link.contentName,
              });
            }}
            onDelete={(recipientId) => api.setDeleteRecipientId(recipientId)}
          />
        ),
        enableSorting: false,
        enableHiding: false,
      },
    ],
    [api, translate, t],
  );
}
