/* @license Enterprise */

"use client";

import { useMemo } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import {
  needsEndpoint,
  type StorageProvider,
} from "@hvelv/object-storage/shared";
import { Button } from "@hvelv/ui/components/button";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { Input } from "@hvelv/ui/components/input";
import { Switch } from "@hvelv/ui/components/switch";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";

import {
  storageProviderOptions,
  type StorageProviderGuide,
} from "../../storageProviderUi";
import type {
  CredentialReveal,
  useStorageConnection,
} from "../useStorageConnection";
import { SecretField } from "./SecretField";

type StorageConnectionActions = ReturnType<typeof useStorageConnection>;

interface ConnectionFormFieldsProps {
  form: StorageConnectionActions["form"];
  provider: StorageProvider;
  isPending: boolean;
  guide: StorageProviderGuide;
  reveal: CredentialReveal;
  onRevealChange: (
    update: (prev: CredentialReveal) => CredentialReveal,
  ) => void;
  hasCredentials: boolean;
  onProviderChange: (provider: StorageProvider) => void;
  testDraft: () => void;
}

export function ConnectionFormFields({
  form,
  provider,
  isPending,
  guide,
  reveal,
  onRevealChange,
  hasCredentials,
  onProviderChange,
  testDraft,
}: ConnectionFormFieldsProps) {
  const { t } = useLingui();
  const providerOptions = useMemo(() => storageProviderOptions(t), [t]);
  const isR2 = provider === "cloudflare_r2";
  const isMinio = provider === "minio";

  return (
    <>
      <FormField
        control={form.control}
        name="provider"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t`Provider`}</FormLabel>
            <FormControl>
              <DropdownSelect
                value={field.value}
                placeholder={t`Select provider`}
                disabled={isPending}
                options={providerOptions}
                onValueChange={(v) => {
                  if (!v) return;
                  onProviderChange(v as StorageProvider);
                }}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className="grid gap-4 md:grid-cols-2">
        {!needsEndpoint(provider) ? (
          <div className="rounded-md border p-3 md:col-span-2">
            <div className="text-sm font-medium">{t`Endpoint`}</div>
            <div className="text-muted-foreground text-xs">
              {t`For Amazon S3 we use the standard AWS endpoint for the selected region. No custom endpoint is needed.`}
            </div>
          </div>
        ) : (
          <FormField
            control={form.control}
            name="endpoint"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t`Endpoint`}</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    placeholder={guide.endpointEx}
                    disabled={isPending}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        <FormField
          control={form.control}
          name="bucket"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t`Bucket`}</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  placeholder="my-bucket"
                  disabled={isPending}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <FormField
          control={form.control}
          name="region"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t`Signing region`}</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  placeholder="us-east-1"
                  disabled={isPending || isR2}
                />
              </FormControl>
              <div className="text-muted-foreground text-xs">
                {guide.regionHint}
              </div>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="keyPrefix"
          render={({ field }) => {
            const storageKeyPrefix = field.value || "hvelv/";
            return (
              <FormItem>
                <FormLabel>{t`Prefix (required)`}</FormLabel>
                <FormControl>
                  <Input {...field} placeholder="hvelv/" disabled={isPending} />
                </FormControl>
                <div className="text-muted-foreground text-xs">
                  <Trans>
                    We store files under{" "}
                    <span className="font-medium">
                      organizationId/{storageKeyPrefix}
                    </span>
                  </Trans>
                </div>
                <FormMessage />
              </FormItem>
            );
          }}
        />
      </div>

      {isMinio ? (
        <FormField
          control={form.control}
          name="forcePathStyle"
          render={({ field }) => (
            <FormItem className="flex items-center justify-between rounded-md border p-3">
              <div>
                <FormLabel>{t`Path-style addressing`}</FormLabel>
                <div className="text-muted-foreground text-xs">
                  {t`Recommended for most MinIO setups.`}
                </div>
              </div>
              <FormControl>
                <Switch
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  disabled={isPending}
                />
              </FormControl>
            </FormItem>
          )}
        />
      ) : null}

      {!hasCredentials ? (
        <div className="grid gap-4 md:grid-cols-2">
          <FormField
            control={form.control}
            name="accessKeyId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t`Access key`}</FormLabel>
                <FormControl>
                  <SecretField
                    value={field.value}
                    onChange={field.onChange}
                    autoComplete="off"
                    disabled={isPending}
                    showValue={reveal.accessKey}
                    onToggleShow={() =>
                      onRevealChange((v) => ({ ...v, accessKey: !v.accessKey }))
                    }
                  />
                </FormControl>
                <div className="text-muted-foreground text-xs">
                  {t`Required to connect.`}
                </div>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="secretAccessKey"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t`Secret key`}</FormLabel>
                <FormControl>
                  <SecretField
                    value={field.value}
                    onChange={field.onChange}
                    autoComplete="new-password"
                    disabled={isPending}
                    showValue={reveal.secretKey}
                    onToggleShow={() =>
                      onRevealChange((v) => ({ ...v, secretKey: !v.secretKey }))
                    }
                  />
                </FormControl>
                <div className="text-muted-foreground text-xs">
                  {t`Required to connect.`}
                </div>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="flex justify-end md:col-span-2">
            <Button
              type="button"
              variant="secondary"
              loading={isPending}
              disabled={isPending}
              onClick={testDraft}
              text={t`Test connection`}
            />
          </div>
        </div>
      ) : null}
    </>
  );
}
