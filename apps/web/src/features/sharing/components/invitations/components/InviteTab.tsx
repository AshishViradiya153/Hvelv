"use client";

import * as React from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { TableToolbar } from "@hvelv/ui/components/dataTable/toolbar";
import { Clock, History, Mail } from "@hvelv/ui/components/icons";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";

import { LinkInvitesEmpty } from "@/components/common/dataTableEmptyStates";
import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import { lockIcon } from "@/features/billing";
import type { Link } from "@/features/links";
import { FailedDeliveryBanner } from "@/features/sharing/components/invitations/components/FailedDeliveryBanner";
import { InviteCollapsibleSection } from "@/features/sharing/components/invitations/InviteCollapsibleSection";
import { useRecipientActions } from "@/features/sharing/components/invitations/useRecipientActions";
import { useRecipientLabels } from "@/features/sharing/components/invitations/useRecipientStatusLabels";
import useInviteCampaigns from "@/features/sharing/hooks/invitations/useInviteCampaigns";
import useInviteRecipients from "@/features/sharing/hooks/invitations/useInviteRecipients";
import {
  canRetry,
  isFailedDelivery,
} from "@/features/sharing/shared/invitations/shared.ts";
import {
  deleteInviteCampaign,
  deleteInviteRecipient,
} from "@/lib/actions/linkInvite";
import { invalidateLinkInvitations } from "@/lib/query/invalidation";

import { CampaignsTable } from "./CampaignsTable";
import { InviteTabDialogs } from "./InviteTabDialogs";
import { useInviteCampaignActions } from "./useInviteCampaignActions";
import { useInviteDialogs } from "./useInviteDialogs";
import { useInviteRecipientColumns } from "./useInviteRecipientColumns";

interface InviteTabProps {
  organizationSlug: string;
  organizationId: string;
  organizationName: string;
  link: Link;
  readOnly?: boolean | undefined;
  inviteLocked: boolean;
  guardInvite: (onAllow: () => void) => void;
  /** Page contexts use wider section spacing than embedded ones. */
  variant?: "embedded" | "page" | undefined;
}

export function InviteTab({
  organizationSlug,
  organizationId,
  organizationName,
  link,
  readOnly = false,
  inviteLocked,
  guardInvite,
  variant = "embedded",
}: InviteTabProps) {
  const stackSpacing = variant === "page" ? "space-y-6" : "space-y-2";
  const linkId = link.id;
  const { t } = useLingui();
  const recipientStatusLabels = useRecipientLabels();
  const sendIcon = lockIcon(inviteLocked, <Mail className="h-4 w-4" />);
  const dialogs = useInviteDialogs();
  const { setSendOpen, setEditCampaignId, setDuplicateCampaignId } = dialogs;
  const [campaignActionId, setCampaignActionId] = React.useState<string | null>(
    null,
  );
  const {
    recipients,
    hasMore: hasMoreRecipients,
    loadMore: loadMoreRecipients,
    isFetchingNextPage: isFetchingMoreRecipients,
    isPending: recipientsIsPending,
    error: recipientsError,
    refetch: refetchRecipients,
  } = useInviteRecipients({
    organizationSlug,
    organizationId,
    linkId,
  });
  const {
    pending: pendingCampaigns,
    history: historyCampaigns,
    hasMoreHistory,
    loadMoreHistory,
    isFetchingMoreHistory,
    isPending: campaignsIsPending,
    error: campaignsError,
    refetch: refetchCampaigns,
  } = useInviteCampaigns({
    organizationSlug,
    organizationId,
    linkId,
  });

  const failedDeliveryCount = recipients.filter((row) =>
    isFailedDelivery(row.status, row.campaign.status),
  ).length;

  const retryableCampaigns = historyCampaigns.filter((campaign) =>
    canRetry(
      campaign.status,
      campaign.pendingRecipientCount,
      campaign.updatedAt,
    ),
  );
  const [firstRetryableCampaign] = retryableCampaigns;

  const refresh = React.useCallback(() => {
    void invalidateLinkInvitations(organizationSlug, linkId);
  }, [linkId, organizationSlug]);

  const {
    resend: handleResend,
    revoke: handleRevoke,
    remind,
    busyRecipientId,
  } = useRecipientActions({
    organizationId,
    onSuccess: refresh,
  });

  const { launchCampaign, cancelCampaign, retryCampaign } =
    useInviteCampaignActions({
      organizationId,
      refresh,
      setBusyCampaignId: setCampaignActionId,
    });

  const confirmDeleteCampaign = React.useCallback(async (): Promise<{
    success: boolean;
    error?: string | undefined;
  }> => {
    if (!dialogs.deleteCampaignId) {
      return { success: false, error: t`Campaign not found` };
    }

    setCampaignActionId(dialogs.deleteCampaignId);
    try {
      const result = await deleteInviteCampaign({
        campaignId: dialogs.deleteCampaignId,
        organizationId,
      });
      if (!result.success) {
        return { success: false, error: result.error };
      }
      dialogs.setDeleteCampaignId(null);
      refresh();
      return { success: true };
    } finally {
      setCampaignActionId(null);
    }
  }, [dialogs, organizationId, refresh, t]);

  const confirmDeleteRecipient = React.useCallback(async (): Promise<{
    success: boolean;
    error?: string | undefined;
  }> => {
    if (!dialogs.deleteRecipientId) {
      return { success: false, error: t`Invitation not found` };
    }

    try {
      const result = await deleteInviteRecipient({
        recipientId: dialogs.deleteRecipientId,
        organizationId,
      });
      if (!result.success) {
        return { success: false, error: result.error };
      }
      dialogs.setDeleteRecipientId(null);
      refresh();
      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : t`Delete failed`,
      };
    }
  }, [dialogs, organizationId, refresh, t]);

  const columns = useInviteRecipientColumns({
    readOnly,
    busyRecipientId,
    guardInvite,
    recipientStatusLabels,
    recipients,
    setDeleteRecipientId: dialogs.setDeleteRecipientId,
    setPendingAction: dialogs.setPendingAction,
  });

  const { table } = useDataTable({
    data: recipients,
    columns,
    pageCount: 1,
    manualSorting: false,
    manualFiltering: false,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: 10000,
      },
      sorting: [{ id: "lastSentAt", desc: true }],
      columnPinning: { start: [], end: ["actions"] },
    },
    queryKeys: {
      sort: `linkInvitesSort-${linkId}`,
    },
  });

  const hasActiveFilters =
    table.state.columnFilters.length > 0 || Boolean(table.state.globalFilter);

  const openSendDialog = () => guardInvite(() => setSendOpen(true));

  const openEditCampaign = (campaignId: string) =>
    guardInvite(() => setEditCampaignId(campaignId));

  const openDuplicateCampaign = (campaignId: string) =>
    guardInvite(() => setDuplicateCampaignId(campaignId));

  const openLaunchCampaign = (campaignId: string) =>
    guardInvite(() => dialogs.setLaunchCampaignId(campaignId));

  const openRetryCampaign = (campaignId: string) =>
    guardInvite(() => dialogs.setRetryCampaignId(campaignId));

  const openCancelCampaign = (campaignId: string) =>
    guardInvite(() => dialogs.setCancelCampaignId(campaignId));

  const openDeleteCampaign = (campaignId: string) =>
    guardInvite(() => dialogs.setDeleteCampaignId(campaignId));

  const isLoading = recipientsIsPending || campaignsIsPending;
  const error = recipientsError ?? campaignsError;

  return (
    <div className={stackSpacing}>
      {error ? (
        <DataTableErrorBanner
          error={error}
          hasRows={recipients.length > 0 || historyCampaigns.length > 0}
          fallback={t`Invitations could not be loaded.`}
          onRetry={() => {
            void refetchRecipients();
            void refetchCampaigns();
          }}
        />
      ) : null}
      {pendingCampaigns.length > 0 ? (
        <InviteCollapsibleSection
          title={<Trans>Pending campaigns</Trans>}
          description={
            <Trans>Drafts and scheduled sends waiting to go out.</Trans>
          }
          count={pendingCampaigns.length}
          icon={Clock}
          defaultOpen
          variant={variant}
        >
          <CampaignsTable
            campaigns={pendingCampaigns}
            variant="pending"
            busyCampaignId={campaignActionId}
            tableKey={`${linkId}-pending`}
            {...(!readOnly
              ? {
                  onEdit: openEditCampaign,
                  onLaunch: openLaunchCampaign,
                  onCancel: openCancelCampaign,
                  onDelete: openDeleteCampaign,
                }
              : {})}
          />
        </InviteCollapsibleSection>
      ) : null}

      {historyCampaigns.length > 0 ? (
        <InviteCollapsibleSection
          title={<Trans>Campaign history</Trans>}
          description={
            <Trans>
              Past sends. Send again with updates, or retry delivery failures.
            </Trans>
          }
          count={historyCampaigns.length}
          icon={History}
          defaultOpen={
            pendingCampaigns.length === 0 || retryableCampaigns.length > 0
          }
          variant={variant}
        >
          <CampaignsTable
            campaigns={historyCampaigns}
            variant="history"
            busyCampaignId={campaignActionId}
            tableKey={`${linkId}-history`}
            {...(!readOnly
              ? {
                  onRetry: openRetryCampaign,
                  onDuplicate: openDuplicateCampaign,
                  onDelete: openDeleteCampaign,
                }
              : {})}
          />
          {hasMoreHistory ? (
            <div className="flex justify-center pt-1">
              <Button
                variant="outline"
                size="sm"
                onClick={loadMoreHistory}
                disabled={isFetchingMoreHistory}
                text={<Trans>Load more</Trans>}
              />
            </div>
          ) : null}
        </InviteCollapsibleSection>
      ) : null}

      <InviteCollapsibleSection
        title={<Trans>Email invitations</Trans>}
        description={
          <Trans>
            Individual recipients and delivery status for this link.
          </Trans>
        }
        count={recipients.length}
        icon={Mail}
        defaultOpen
        variant={variant}
        actions={
          !readOnly ? (
            <Button
              variant="outline"
              size="sm"
              onClick={openSendDialog}
              icon={sendIcon}
              text={<Trans>Send via email</Trans>}
            />
          ) : undefined
        }
      >
        <div className="space-y-2">
          <FailedDeliveryBanner
            failedDeliveryCount={failedDeliveryCount}
            retryPendingRecipientCount={
              retryableCampaigns.length === 1 &&
              firstRetryableCampaign &&
              !readOnly
                ? firstRetryableCampaign.pendingRecipientCount
                : null
            }
            onRetry={
              retryableCampaigns.length === 1 &&
              firstRetryableCampaign &&
              !readOnly
                ? () => openRetryCampaign(firstRetryableCampaign.id)
                : undefined
            }
          />

          <DataTable
            table={table}
            aria-busy={isLoading || undefined}
            isLoading={isLoading}
            emptyState={
              recipientsError ? null : (
                <LinkInvitesEmpty
                  hasActiveFilters={hasActiveFilters}
                  actions={
                    !readOnly ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={openSendDialog}
                        icon={sendIcon}
                        text={<Trans>Send via email</Trans>}
                      />
                    ) : undefined
                  }
                />
              )
            }
          >
            <TableToolbar
              table={table}
              className="h-full"
              disabled={isLoading}
            />
          </DataTable>
          {hasMoreRecipients ? (
            <div className="flex justify-center pt-1">
              <Button
                variant="outline"
                size="sm"
                onClick={loadMoreRecipients}
                disabled={isFetchingMoreRecipients}
                text={<Trans>Load more</Trans>}
              />
            </div>
          ) : null}
        </div>
      </InviteCollapsibleSection>

      <InviteTabDialogs
        dialogs={dialogs}
        pendingCampaigns={pendingCampaigns}
        historyCampaigns={historyCampaigns}
        recipients={recipients}
        campaignActionId={campaignActionId}
        busyRecipientId={busyRecipientId}
        handleRevoke={handleRevoke}
        handleResend={handleResend}
        remind={remind}
        launchCampaign={launchCampaign}
        cancelCampaign={cancelCampaign}
        retryCampaign={retryCampaign}
        confirmDeleteCampaign={confirmDeleteCampaign}
        confirmDeleteRecipient={confirmDeleteRecipient}
        link={link}
        organizationId={organizationId}
        organizationName={organizationName}
        organizationSlug={organizationSlug}
        onSuccess={refresh}
      />
    </div>
  );
}
