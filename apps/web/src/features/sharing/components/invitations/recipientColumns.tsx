"use client";

import { msg } from "@lingui/core/macro";

import type {
  InvitationRecipientStatus,
  InviteCampaignStatus,
} from "@hvelv/db/enums";
import type { TrMsg } from "@hvelv/shared/lib/i18n/msgTr";
import { Badge } from "@hvelv/ui/components/badge";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { recipientStatusVariant } from "@/features/sharing/shared/invitations/shared.ts";

import {
  recipientStatusFilters,
  recipientStatusLabel,
  useRecipientLabels,
} from "./useRecipientStatusLabels";

type RecipientRowLike = {
  status: InvitationRecipientStatus;
  campaign: { status: InviteCampaignStatus };
  lastSentAt: string | null;
  firstViewedAt: string | null;
  resendCount: number;
};

export function createRecipientStatusColumn<T extends RecipientRowLike>(
  recipientStatusLabels: ReturnType<typeof useRecipientLabels>,
  translate: TrMsg,
): ColumnDef<T> {
  return {
    id: "status",
    accessorKey: "status",
    size: 120,
    minSize: 100,
    maxSize: 140,
    header: ({ column }) => (
      <TableColumnHeader column={column} label={translate(msg`Status`)} />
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
      label: translate(msg`Status`),
      variant: "select" as const,
      align: "center",
      options: recipientStatusFilters(recipientStatusLabels),
    },
  };
}

type RecipientDateColumnId = "lastSentAt" | "firstViewedAt";

export function createRecipientDateColumn<T extends RecipientRowLike>(
  id: RecipientDateColumnId,
  translate: TrMsg,
): ColumnDef<T> {
  const label =
    id === "lastSentAt" ? translate(msg`Last sent`) : translate(msg`Viewed`);

  return {
    id,
    accessorKey: id,
    size: 150,
    minSize: 130,
    maxSize: 180,
    header: ({ column }) => <TableColumnHeader column={column} label={label} />,
    cell: ({ row }) => {
      if (!row.original[id]) return null;

      return (
        <FormattedDateTime
          date={row.original[id]}
          className="text-muted-foreground text-sm"
        />
      );
    },
  };
}

export function resendCountColumn<T extends RecipientRowLike>(
  translate: TrMsg,
): ColumnDef<T> {
  return {
    id: "resendCount",
    meta: { align: "center" },
    accessorKey: "resendCount",
    size: 100,
    minSize: 80,
    maxSize: 120,
    header: ({ column }) => (
      <TableColumnHeader column={column} label={translate(msg`Follow-ups`)} />
    ),
    cell: ({ row }) => {
      if (row.original.resendCount <= 0) return null;

      return (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.resendCount}
        </span>
      );
    },
  };
}
