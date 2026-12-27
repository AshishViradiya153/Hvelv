"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { Mail } from "@hvelv/ui/components/icons";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { RecipientActions } from "@/features/sharing/components/invitations/RecipientActions";
import {
  recipientStatusFilters,
  recipientStatusLabel,
  useRecipientLabels,
} from "@/features/sharing/components/invitations/useRecipientStatusLabels";
import type { LinkInviteRecipientRow } from "@/features/sharing/shared/invitations/clientTypes";
import { recipientStatusVariant } from "@/features/sharing/shared/invitations/shared.ts";

import type { PendingAction } from "./useInviteDialogs";

type RecipientRow = LinkInviteRecipientRow;

export function useInviteRecipientColumns({
  readOnly,
  busyRecipientId,
  guardInvite,
  recipientStatusLabels,
  recipients,
  setDeleteRecipientId,
  setPendingAction,
}: {
  readOnly: boolean;
  busyRecipientId: string | null;
  guardInvite: (onAllow: () => void) => void;
  recipientStatusLabels: ReturnType<typeof useRecipientLabels>;
  recipients: RecipientRow[];
  setDeleteRecipientId: React.Dispatch<React.SetStateAction<string | null>>;
  setPendingAction: React.Dispatch<React.SetStateAction<PendingAction | null>>;
}): ColumnDef<RecipientRow>[] {
  const { t } = useLingui();

  return React.useMemo<ColumnDef<RecipientRow>[]>(() => {
    const baseColumns: ColumnDef<RecipientRow>[] = [
      {
        id: "recipientEmail",
        accessorKey: "recipientEmail",
        size: 240,
        minSize: 180,
        maxSize: 320,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Recipient`} />
        ),
        cell: ({ row }) => (
          <div className="flex min-w-0 items-center gap-2">
            <Mail className="text-muted-foreground h-4 w-4 shrink-0" />
            <span className="text-foreground min-w-0 font-mono text-sm">
              <ScrollText>{row.original.recipientEmail}</ScrollText>
            </span>
          </div>
        ),
        enableColumnFilter: true,
        meta: {
          label: t`Recipient`,
          variant: "text" as const,
          placeholder: t`Search recipients...`,
        },
      },
      {
        id: "status",
        accessorKey: "status",
        size: 120,
        minSize: 100,
        maxSize: 140,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Status`} />
        ),
        cell: ({ row }) => (
          <Badge
            variant={recipientStatusVariant(
              row.original.status,
              row.original.campaign.status,
            )}
          >
            {recipientStatusLabel(
              row.original.status,
              row.original.campaign.status,
              recipientStatusLabels,
            )}
          </Badge>
        ),
        enableColumnFilter: true,
        meta: {
          label: t`Status`,
          variant: "select" as const,
          options: recipientStatusFilters(recipientStatusLabels),
          align: "center",
        },
      },
      {
        id: "lastSentAt",
        accessorKey: "lastSentAt",
        size: 150,
        minSize: 130,
        maxSize: 180,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Last sent`} />
        ),
        cell: ({ row }) => {
          if (!row.original.lastSentAt) return null;
          return (
            <FormattedDateTime
              date={row.original.lastSentAt}
              className="text-muted-foreground text-sm"
            />
          );
        },
      },
      {
        id: "firstViewedAt",
        accessorKey: "firstViewedAt",
        size: 150,
        minSize: 130,
        maxSize: 180,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Viewed`} />
        ),
        cell: ({ row }) => {
          if (!row.original.firstViewedAt) return null;

          return (
            <FormattedDateTime
              date={row.original.firstViewedAt}
              className="text-muted-foreground text-sm"
            />
          );
        },
      },
      {
        id: "resendCount",
        meta: { align: "center" },
        accessorKey: "resendCount",
        size: 100,
        minSize: 80,
        maxSize: 120,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Follow-ups`} />
        ),
        cell: ({ row }) => {
          if (row.original.resendCount <= 0) return null;

          return (
            <span className="text-muted-foreground text-sm tabular-nums">
              {row.original.resendCount}
            </span>
          );
        },
      },
    ];

    if (readOnly) {
      return baseColumns;
    }

    const actionsColumn: ColumnDef<RecipientRow> = {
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
          busyRecipientId={busyRecipientId}
          onRemind={(recipientId) => {
            guardInvite(() => {
              const recipient = recipients.find(
                (row) => row.id === recipientId,
              );
              if (!recipient) return;
              setPendingAction({
                kind: "remind",
                recipientId,
                email: recipient.recipientEmail,
              });
            });
          }}
          onResend={(recipientId) => {
            guardInvite(() => {
              const recipient = recipients.find(
                (row) => row.id === recipientId,
              );
              if (!recipient) return;
              setPendingAction({
                kind: "resend",
                recipientId,
                email: recipient.recipientEmail,
              });
            });
          }}
          onRevoke={(recipientId) => {
            const recipient = recipients.find((row) => row.id === recipientId);
            if (!recipient) return;
            setPendingAction({
              kind: "revoke",
              recipientId,
              email: recipient.recipientEmail,
            });
          }}
          onDelete={(recipientId) => setDeleteRecipientId(recipientId)}
        />
      ),
      enableSorting: false,
      enableHiding: false,
    };

    return [...baseColumns, actionsColumn];
  }, [
    busyRecipientId,
    guardInvite,
    readOnly,
    recipientStatusLabels,
    recipients,
    setDeleteRecipientId,
    setPendingAction,
    t,
  ]);
}
