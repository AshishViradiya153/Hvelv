/* @license Enterprise */

"use client";

import { useMemo } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import { Form } from "@hvelv/ui/components/form";
import { Skeleton } from "@hvelv/ui/components/skeleton";

import type { StorageMeta } from "@/lib/storage/customerMeta";

import { ExistingCard } from "../ImportExisting/ExistingCard";
import { StorageActivity } from "../StorageActivity";
import { storageProviderGuide } from "../storageProviderUi";
import { StorageSetupGuideSheet } from "../StorageSetupGuideSheet";
import { RotateCredentialsDialog } from "./dialogs/RotateCredentialsDialog";
import { StorageConfirmDialog } from "./dialogs/StorageConfirmDialog";
import { ConnectionFormFields } from "./fields/ConnectionFormFields";
import { CredentialsStatus } from "./fields/CredentialsStatus";
import { SafeByDefaultCard } from "./fields/SafeByDefaultCard";
import type { useStorageConnection } from "./useStorageConnection";

type StorageFormActions = ReturnType<typeof useStorageConnection>;

interface StorageFormProps {
  existing: StorageMeta | null;
  organizationId: string;
  organizationSlug: string;
  organizationMetadata: string | null;
  onUpdated: () => Promise<unknown>;
  actions: StorageFormActions;
  isLoading?: boolean | undefined;
}

export function StorageForm({
  existing,
  organizationId,
  organizationSlug,
  organizationMetadata,
  onUpdated,
  actions,
  isLoading = false,
}: StorageFormProps) {
  const { t } = useLingui();
  const {
    isPending,
    rotateOpen,
    setRotateOpen,
    setupOpen,
    setSetupOpen,
    reveal,
    setReveal,
    disconnectOpen,
    setDisconnectOpen,
    confirmUpdateOpen,
    setConfirmUpdateOpen,
    confirmConnectOpen,
    setConfirmConnectOpen,
    form,
    rotateForm,
    provider,
    bucket,
    keyPrefix,
    connectionStatus,
    accessKeyIdLast4,
    onProviderChange,
    testDraft,
    testSaved,
    onRotate,
    onSubmit,
    onConfirmUpdate,
    onConfirmConnect,
    onDisconnect,
  } = actions;

  const guide = useMemo(() => storageProviderGuide(provider, t), [provider, t]);
  const hasCredentials = Boolean(existing?.credentialId);
  const statusText = isLoading ? "" : connectionStatus;

  return (
    <div className="space-y-6">
      <Card className="gap-0 p-0!">
        <CardHeader className="flex flex-col gap-0 border-b py-2!">
          <CardTitle className="text-base font-medium">
            {t`Connected storage`}
          </CardTitle>
          <CardDescription className="text-xs">
            {isLoading ? (
              <Skeleton
                className="inline-block h-3 w-24 align-middle"
                aria-hidden="true"
              />
            ) : null}
            <Trans>
              {statusText}. Hvelv will only read and write objects created by
              your workspace.
            </Trans>
          </CardDescription>
        </CardHeader>

        <Form {...form}>
          <fieldset
            disabled={isLoading}
            aria-busy={isLoading}
            className="m-0 min-w-0 border-0 p-0"
          >
            <form onSubmit={form.handleSubmit(onSubmit)}>
              <CardContent className="flex flex-col gap-y-4 border-b px-6 py-4 last:border-none">
                {hasCredentials ? (
                  <CredentialsStatus
                    accessKeyIdLast4={accessKeyIdLast4}
                    isPending={isPending}
                    onTest={testSaved}
                    onRotate={() => setRotateOpen(true)}
                  />
                ) : null}

                <SafeByDefaultCard
                  isPending={isPending}
                  onOpenGuide={() => setSetupOpen(true)}
                />

                <ConnectionFormFields
                  form={form}
                  provider={provider}
                  isPending={isPending}
                  guide={guide}
                  reveal={reveal}
                  onRevealChange={setReveal}
                  hasCredentials={hasCredentials}
                  onProviderChange={onProviderChange}
                  testDraft={testDraft}
                />
              </CardContent>

              <CardFooter className="flex flex-col gap-2 px-6 py-3 md:flex-row md:items-center md:justify-between">
                <div className="text-muted-foreground text-xs">
                  {t`Credentials are stored encrypted and never sent back to your browser.`}
                </div>
                <div className="flex items-center gap-2">
                  {hasCredentials ? (
                    <Button
                      type="button"
                      variant="destructive"
                      onClick={() => setDisconnectOpen(true)}
                      loading={isPending}
                      disabled={isPending}
                      text={t`Disconnect`}
                    />
                  ) : null}
                  <Button
                    type="submit"
                    disabled={isPending}
                    loading={isPending}
                    text={hasCredentials ? t`Update connection` : t`Connect`}
                  />
                </div>
              </CardFooter>
            </form>
          </fieldset>
        </Form>
      </Card>

      <ExistingCard
        organizationId={organizationId}
        organizationSlug={organizationSlug}
        organizationMetadata={organizationMetadata}
        existing={existing}
        onUpdated={onUpdated}
      />

      <RotateCredentialsDialog
        open={rotateOpen}
        onOpenChange={setRotateOpen}
        form={rotateForm}
        isPending={isPending}
        onSubmit={onRotate}
      />

      <StorageSetupGuideSheet
        open={setupOpen}
        onOpenChange={setSetupOpen}
        provider={provider}
        organizationId={organizationId}
        bucket={bucket}
        keyPrefix={keyPrefix}
        disabled={isPending}
      />

      <StorageActivity />

      <StorageConfirmDialog
        open={disconnectOpen}
        onOpenChange={setDisconnectOpen}
        title={t`Disconnect Private S3 storage?`}
        description={t`New uploads will return to Hvelv storage, and files in your bucket will no longer be accessible in Hvelv. Download/export them first — Hvelv never deletes your bucket or files. Your Private S3 storage add-on will also be canceled at the end of the billing period.`}
        acknowledgeLabel={t`I have downloaded everything I need from my bucket`}
        confirmLabel={t`Disconnect`}
        destructive
        isPending={isPending}
        onConfirm={onDisconnect}
      />

      <StorageConfirmDialog
        open={confirmUpdateOpen}
        onOpenChange={setConfirmUpdateOpen}
        title={t`Update storage connection?`}
        description={t`Changing bucket, prefix, endpoint, or provider makes existing files unavailable in Hvelv — we never move files. Download/export and remove them before continuing, then upload again to the new destination (ZIP upload recreates your folder structure).`}
        confirmLabel={t`Update connection`}
        isPending={isPending}
        onConfirm={onConfirmUpdate}
      />

      <StorageConfirmDialog
        open={confirmConnectOpen}
        onOpenChange={setConfirmConnectOpen}
        title={t`Connect storage?`}
        description={t`Hvelv will write new uploads under the configured prefix. We never move existing files — if you already have content in Hvelv, download/export and remove it first, then upload again (ZIP upload recreates your folder structure). We never scan your bucket unless you explicitly enable Import.`}
        confirmLabel={t`Connect`}
        isPending={isPending}
        onConfirm={onConfirmConnect}
      />
    </div>
  );
}
