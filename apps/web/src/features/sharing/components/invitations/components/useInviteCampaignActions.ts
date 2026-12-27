"use client";

import { useCallback } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import {
  cancelInviteCampaign,
  launchInviteCampaign,
  retryInviteCampaign,
} from "@/lib/actions/linkInvite";

type CampaignActionArgs = { campaignId: string; organizationId: string };
type CampaignAction = (args: CampaignActionArgs) => Promise<{
  success: boolean;
  error?: string | undefined;
}>;

export function useInviteCampaignActions({
  organizationId,
  refresh,
  setBusyCampaignId,
}: {
  organizationId: string;
  refresh: () => void;
  setBusyCampaignId: (id: string | null) => void;
}) {
  const { t } = useLingui();

  const run = useCallback(
    async (action: CampaignAction, campaignId: string, fallback: string) => {
      setBusyCampaignId(campaignId);
      try {
        const result = await action({ campaignId, organizationId });
        if (!result.success) {
          toast.error(result.error ?? fallback);
          return result;
        }
        refresh();
        return result;
      } catch (error) {
        const message = error instanceof Error ? error.message : fallback;
        toast.error(message);
        return { success: false, error: message };
      } finally {
        setBusyCampaignId(null);
      }
    },
    [organizationId, refresh, setBusyCampaignId],
  );

  const launchCampaign = useCallback(
    (campaignId: string) =>
      run(launchInviteCampaign, campaignId, t`Send failed`),
    [run, t],
  );

  const cancelCampaign = useCallback(
    (campaignId: string) =>
      run(cancelInviteCampaign, campaignId, t`Cancel failed`),
    [run, t],
  );

  const retryCampaign = useCallback(
    (campaignId: string) =>
      run(retryInviteCampaign, campaignId, t`Retry failed`),
    [run, t],
  );

  return { launchCampaign, cancelCampaign, retryCampaign };
}
