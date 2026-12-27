"use client";

import * as React from "react";
import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";

import type { InviteCampaignStatus } from "@hvelv/db/enums";
import { Badge } from "@hvelv/ui/components/badge";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { CalendarClock } from "@hvelv/ui/components/icons";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import type { LinkInvitationCampaignRow } from "@/features/sharing/shared/invitations/clientTypes";
import {
  campaignVariant,
  canRetry,
} from "@/features/sharing/shared/invitations/shared.ts";

import { CampaignActions } from "./CampaignActions";

export type CampaignRow = LinkInvitationCampaignRow;

function campaignStatusLabel(status: InviteCampaignStatus) {
  switch (status) {
    case "DRAFT":
      return <Trans>Draft</Trans>;
    case "SCHEDULED":
      return <Trans>Scheduled</Trans>;
    case "SENDING":
      return <Trans>Sending</Trans>;
    case "SENT":
      return <Trans>Sent</Trans>;
    case "PARTIAL_FAILURE":
      return <Trans>Partial failure</Trans>;
    case "CANCELLED":
      return <Trans>Cancelled</Trans>;
    default:
      return status;
  }
}

function campaignWhenValue(campaign: CampaignRow): string {
  if (campaign.status === "SCHEDULED" && campaign.scheduledAt) {
    return campaign.scheduledAt;
  }
  return campaign.sentAt ?? campaign.createdAt;
}

function CampaignWhenCell({ campaign }: { campaign: CampaignRow }) {
  const scheduledAt = campaign.scheduledAt;
  const isScheduled = campaign.status === "SCHEDULED" && scheduledAt != null;
  const date =
    isScheduled && scheduledAt
      ? scheduledAt
      : (campaign.sentAt ?? campaign.createdAt);

  return (
    <div className="flex min-w-0 items-center gap-1.5">
      {isScheduled ? (
        <CalendarClock className="text-muted-foreground h-3.5 w-3.5 shrink-0" />
      ) : null}
      <div className="min-w-0">
        <p className="text-muted-foreground text-xs">
          {isScheduled ? (
            <Trans>Scheduled for</Trans>
          ) : campaign.sentAt ? (
            <Trans>Sent</Trans>
          ) : (
            <Trans>Created</Trans>
          )}
        </p>
        <FormattedDateTime
          date={date}
          className="text-muted-foreground text-sm"
        />
      </div>
    </div>
  );
}

interface CampaignsTableProps {
  campaigns: CampaignRow[];
  variant: "pending" | "history";
  busyCampaignId: string | null;
  tableKey: string;
  onEdit?: ((campaignId: string) => void) | undefined;
  onLaunch?: ((campaignId: string) => void) | undefined;
  onCancel?: ((campaignId: string) => void) | undefined;
  onRetry?: ((campaignId: string) => void) | undefined;
  onDuplicate?: ((campaignId: string) => void) | undefined;
  onDelete?: ((campaignId: string) => void) | undefined;
}

export function CampaignsTable({
  campaigns,
  variant,
  busyCampaignId,
  tableKey,
  onEdit,
  onLaunch,
  onCancel,
  onRetry,
  onDuplicate,
  onDelete,
}: CampaignsTableProps) {
  const { i18n, t } = useLingui();

  const columns = React.useMemo<ColumnDef<CampaignRow>[]>(
    () => [
      {
        id: "status",
        meta: { align: "center" },
        accessorKey: "status",
        size: 140,
        minSize: 120,
        maxSize: 160,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Status`} />
        ),
        cell: ({ row }) => (
          <Badge variant={campaignVariant(row.original.status)}>
            {campaignStatusLabel(row.original.status)}
          </Badge>
        ),
      },
      {
        id: "recipientCount",
        meta: { align: "center" },
        accessorKey: "recipientCount",
        size: 140,
        minSize: 120,
        maxSize: 180,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Recipients`} />
        ),
        cell: ({ row }) => {
          const showFailures = canRetry(
            row.original.status,
            row.original.pendingRecipientCount,
            row.original.updatedAt,
          );

          return (
            <div className="space-y-0.5">
              <span className="text-muted-foreground text-sm tabular-nums">
                {i18n._(
                  plural(row.original.recipientCount, {
                    one: "# recipient",
                    other: "# recipients",
                  }),
                )}
              </span>
              {showFailures ? (
                <p className="text-destructive text-xs font-medium">
                  {i18n._(
                    plural(row.original.pendingRecipientCount, {
                      one: "# delivery failed",
                      other: "# deliveries failed",
                    }),
                  )}
                </p>
              ) : null}
            </div>
          );
        },
      },
      {
        id: "createdAt",
        accessorFn: campaignWhenValue,
        size: 180,
        minSize: 160,
        maxSize: 220,
        header: ({ column }) => (
          <TableColumnHeader
            column={column}
            label={variant === "pending" ? t`When` : t`Date`}
          />
        ),
        cell: ({ row }) => <CampaignWhenCell campaign={row.original} />,
      },
      {
        id: "actions",
        meta: { align: "right" },
        size: 168,
        minSize: 168,
        maxSize: 188,
        header: () => <span className="sr-only">{t`Actions`}</span>,
        cell: ({ row }) => (
          <CampaignActions
            campaign={row.original}
            variant={variant}
            isBusy={busyCampaignId === row.original.id}
            onEdit={onEdit}
            onLaunch={onLaunch}
            onCancel={onCancel}
            onRetry={onRetry}
            onDuplicate={onDuplicate}
            onDelete={onDelete}
          />
        ),
        enableSorting: false,
        enableHiding: false,
      },
    ],
    [
      busyCampaignId,
      i18n,
      onCancel,
      onDelete,
      onDuplicate,
      onEdit,
      onLaunch,
      onRetry,
      t,
      variant,
    ],
  );

  const { table } = useDataTable({
    data: campaigns,
    columns,
    pageCount: 1,
    manualSorting: false,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: Math.max(campaigns.length, 5),
      },
      sorting: [{ id: "createdAt", desc: true }],
      columnPinning: { start: [], end: ["actions"] },
    },
    queryKeys: {
      sort: `linkCampaignsSort-${tableKey}`,
    },
  });

  return <DataTable table={table} />;
}
