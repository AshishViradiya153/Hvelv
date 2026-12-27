/* @license Enterprise */

"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { asOrganizationId } from "@hvelv/shared/lib/ids";
import { Button } from "@hvelv/ui/components/button";

import { PrivateS3Section, usePrivateS3Billing } from "@/features/billing";
import { parseOrgMetadata } from "@/features/organization/shared/utils/organizationMetadata.ts";
import {
  disconnectStorage,
  getConnectedStorageMeta,
} from "@/lib/actions/orgStorage";
import { actionOutcomeError, readActionError } from "@/lib/api/clientErrors";
import { parseStorage } from "@/lib/storage/customerMeta";

import { StorageForm } from "./StorageForm";
import { useStorageConnection } from "./useStorageConnection";

type Props = {
  organizationId: string;
  organizationSlug: string;
  organizationMetadata: string | null;
  onUpdated: () => Promise<unknown>;
  isLoading?: boolean | undefined;
};

export function ConnectedStorage(props: Props) {
  const { t } = useLingui();
  const storageSettingsError = t`Could not load storage settings`;
  const billing = usePrivateS3Billing();
  const {
    privateS3,
    billingEnabled,
    canManage,
    isPending: billingPending,
    refetch: refetchBilling,
  } = billing;
  const addonState = privateS3?.state ?? "locked";
  const addonRequired =
    !billingPending &&
    billingEnabled &&
    addonState !== "active" &&
    addonState !== "cancel_at_period_end" &&
    addonState !== "past_due";
  // Connection state loads through the developers:storage-gated action.
  const {
    data: metaResult,
    error,
    isPending,
    refetch,
  } = useQuery({
    queryKey: ["org-storage-meta", props.organizationId, storageSettingsError],
    queryFn: async () => {
      const result = await getConnectedStorageMeta({
        organizationId: props.organizationId,
      });
      // Never resolve null on failure: it would look disconnected.
      if (!result.success) {
        throw actionOutcomeError(
          readActionError(result) ?? {
            message: storageSettingsError,
          },
        );
      }
      return result.data.meta;
    },
  });
  const existing = useMemo(
    () =>
      metaResult !== undefined
        ? metaResult
        : parseStorage(parseOrgMetadata(props.organizationMetadata)),
    [metaResult, props.organizationMetadata],
  );

  const bucketName = existing?.bucket ?? "";
  const actions = useStorageConnection({
    organizationId: props.organizationId,
    onUpdated: props.onUpdated,
    existing,
  });

  const onDisconnectReadOnly = async () => {
    const result = await disconnectStorage({
      organizationId: asOrganizationId(props.organizationId),
    });
    if (!result.success) {
      toast.error(result.error || t`Failed to disconnect storage`);
      return;
    }
    toast.success(t`Storage disconnected`);
    await props.onUpdated();
    await refetchBilling();
    await refetch();
  };

  // Fail closed: without the gated read, the form would invite overwrites.
  if (error) {
    return (
      <div className="border-destructive/40 bg-destructive/10 text-destructive mb-4 rounded-md border px-3 py-2 text-xs">
        <p>{storageSettingsError}</p>
        <p className="mt-1 opacity-80">{error.message}</p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="mt-2"
          onClick={() => void refetch()}
          text={t`Retry`}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PrivateS3Section billing={billing} onChanged={props.onUpdated} />

      {addonRequired && existing?.credentialId ? (
        <div className="border-border bg-card rounded-md border p-4 text-sm">
          <p className="font-medium">
            {addonState === "expired_read_only"
              ? t`Read-only access`
              : t`Private S3 storage add-on required`}
          </p>
          <p className="text-muted-foreground mt-1 text-xs">
            {addonState === "expired_read_only"
              ? t`Your connected bucket (${bucketName}) is readable until the grace period ends. Add Private S3 storage above to resume uploads, or disconnect to unlink the bucket.`
              : t`Your connected bucket (${bucketName}) is linked, but adding Private S3 storage is required to use it.`}
          </p>
          {canManage ? (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              className="mt-3"
              loading={actions.isPending}
              disabled={actions.isPending}
              onClick={() => void onDisconnectReadOnly()}
              text={t`Disconnect storage`}
            />
          ) : null}
        </div>
      ) : null}

      {!addonRequired ? (
        <>
          {existing?.health?.status === "failed" ? (
            <div className="border-destructive/40 bg-destructive/10 text-destructive mb-4 rounded-md border px-3 py-2 text-xs">
              {t`Our last check could not reach the connected bucket. Uploads and downloads may fail until the connection is fixed — use Test connection below.`}
              {existing.health.error ? (
                <span className="mt-1 block opacity-80">
                  {existing.health.error}
                </span>
              ) : null}
            </div>
          ) : null}
          <StorageForm
            existing={existing}
            organizationId={props.organizationId}
            organizationSlug={props.organizationSlug}
            organizationMetadata={props.organizationMetadata}
            onUpdated={props.onUpdated}
            actions={actions}
            isLoading={props.isLoading || isPending || billingPending}
          />
        </>
      ) : null}
    </div>
  );
}
