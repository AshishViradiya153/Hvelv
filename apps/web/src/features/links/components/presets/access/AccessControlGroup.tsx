"use client";

import { memo, useCallback, useMemo } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { useFormContext, useWatch } from "react-hook-form";

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { InfoIcon } from "@hvelv/ui/components/infoIcon";
import { Switch } from "@hvelv/ui/components/switch";

import { FormGroup } from "@/components/common/forms/FormGroup";
import { featureToggle, type FeatureLock } from "@/features/billing";
import type { LinkSettingsValues } from "@/features/links/components/schemas/linkSettingsSchema";

type AllowDownloadInfoMode = "document" | "dataroom" | "preset";
type NotificationInfoMode = "document" | "upload" | "preset";

interface AccessControlGroupProps {
  disabled?: boolean | undefined;
  hideTitle?: boolean | undefined;
  collapsible?: boolean | undefined;
  disableEmailProtected?: boolean | undefined;
  disableEmailAuthenticated?: boolean | undefined;
  hideAllowDownload?: boolean | undefined;
  allowDownloadInfoMode?: AllowDownloadInfoMode | undefined;
  notificationInfoMode?: NotificationInfoMode | undefined;
  lock?: FeatureLock | undefined;
  emailAuthenticatedLock?: FeatureLock | undefined;
}

const FIELD_NAMES = {
  emailProtected: "emailProtected",
  emailAuthenticated: "emailAuthenticated",
  enableNotification: "enableNotification",
  allowDownload: "allowDownload",
} as const;

type BooleanField =
  | (typeof FIELD_NAMES)[keyof typeof FIELD_NAMES]
  | "enableAllowList"
  | "enableDenyList";

export const AccessControlGroup = memo(function AccessControlGroup({
  disabled = false,
  hideTitle = false,
  collapsible = true,
  disableEmailProtected = false,
  disableEmailAuthenticated = false,
  hideAllowDownload = false,
  allowDownloadInfoMode = "document",
  notificationInfoMode = "document",
  lock,
  emailAuthenticatedLock,
}: AccessControlGroupProps) {
  const { control, setValue } = useFormContext<LinkSettingsValues>();
  const { t } = useLingui();
  const notify = featureToggle(lock);
  const emailAuthenticatedToggle = featureToggle(emailAuthenticatedLock);

  const allowDownloadHints = useMemo(
    () => ({
      document: t`On: viewers can download. Off: view only.`,
      dataroom: t`Dataroom: this works only before link/group download permissions are added. Once permissions exist, they control download.`,
      preset: t`Documents: on = download, off = view only. Datarooms: this works only before granular permissions are added.`,
    }),
    [t],
  );

  const notificationHints = useMemo(
    () => ({
      document: t`Get notified when someone views this link.`,
      upload: t`Get notified when someone opens the link and when they upload documents (one email per upload batch).`,
      preset: t`Get notified when someone views the link or uploads documents, depending on link type.`,
    }),
    [t],
  );

  const [emailProtected, agreementRequiresEmail] = useWatch({
    control,
    name: [FIELD_NAMES.emailProtected, "enableAgreement"],
  });

  const setBooleanValue = useCallback(
    (name: BooleanField, value: boolean): void => {
      setValue(name, value, { shouldValidate: false });
    },
    [setValue],
  );

  const setProtectedField = useCallback(
    (field: BooleanField, value: boolean, featureLock?: FeatureLock): void => {
      const apply = () => {
        setBooleanValue(field, value);
        if (value && !emailProtected) {
          setBooleanValue(FIELD_NAMES.emailProtected, true);
        }
      };
      if (featureLock?.locked && value) {
        featureLock.guard(apply);
        return;
      }
      apply();
    },
    [emailProtected, setBooleanValue],
  );

  const handleEmailAuthChange = useCallback(
    (value: boolean): void =>
      setProtectedField(
        FIELD_NAMES.emailAuthenticated,
        value,
        emailAuthenticatedLock,
      ),
    [emailAuthenticatedLock, setProtectedField],
  );

  const handleNotifyChange = useCallback(
    (value: boolean): void =>
      setProtectedField(FIELD_NAMES.enableNotification, value, lock),
    [lock, setProtectedField],
  );

  const handleEmailProtectedChange = useCallback(
    (value: boolean): void => {
      if (!value && agreementRequiresEmail) {
        return;
      }
      setBooleanValue(FIELD_NAMES.emailProtected, value);

      if (!value) {
        // Keep allow/block inputs so re-enabling restores them.
        setBooleanValue(FIELD_NAMES.emailAuthenticated, false);
        setBooleanValue(FIELD_NAMES.enableNotification, false);
        setBooleanValue("enableAllowList", false);
        setBooleanValue("enableDenyList", false);
      }
    },
    [agreementRequiresEmail, setBooleanValue],
  );

  return (
    <FormGroup
      title={t`Access Control`}
      description={t`Configure who can access the link and what they can do`}
      hideTitle={hideTitle}
      collapsible={collapsible}
    >
      <FormField
        control={control}
        name={FIELD_NAMES.emailProtected}
        render={({ field }) => (
          <FormItem>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <FormLabel className="mb-0!">
                  <Trans>Email Protection</Trans>
                </FormLabel>
                <InfoIcon
                  content={
                    agreementRequiresEmail
                      ? t`Required when an agreement is attached so viewers can be identified.`
                      : t`Require viewers to enter their email before accessing. Allow & block lists need this on.`
                  }
                />
              </div>
              <FormControl>
                <Switch
                  checked={field.value}
                  onCheckedChange={handleEmailProtectedChange}
                  disabled={
                    disabled || disableEmailProtected || agreementRequiresEmail
                  }
                />
              </FormControl>
            </div>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name={FIELD_NAMES.emailAuthenticated}
        render={({ field }) => (
          <FormItem>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <FormLabel className="mb-0!">
                  <Trans>Email Authentication</Trans>
                </FormLabel>
                <InfoIcon
                  content={
                    disableEmailAuthenticated
                      ? t`Required for collect and upload links so uploaders verify ownership.`
                      : t`Require viewers to verify their email address with a one-time password (OTP)`
                  }
                />
              </div>
              <FormControl>
                <Switch
                  checked={field.value}
                  thumbIcon={emailAuthenticatedToggle.thumbIcon}
                  onCheckedChange={handleEmailAuthChange}
                  disabled={
                    disabled ||
                    disableEmailAuthenticated ||
                    emailAuthenticatedToggle.disabled
                  }
                />
              </FormControl>
            </div>
            <FormMessage />
          </FormItem>
        )}
      />
      {!hideAllowDownload && (
        <FormField
          control={control}
          name={FIELD_NAMES.allowDownload}
          render={({ field }) => (
            <FormItem>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <FormLabel className="mb-0!">
                    <Trans>Allow Download</Trans>
                  </FormLabel>
                  <InfoIcon
                    content={allowDownloadHints[allowDownloadInfoMode]}
                  />
                </div>
                <FormControl>
                  <Switch
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    disabled={disabled}
                  />
                </FormControl>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
      )}
      <FormField
        control={control}
        name={FIELD_NAMES.enableNotification}
        render={({ field }) => (
          <FormItem>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <FormLabel className="mb-0!">
                  <Trans>Enable Notifications</Trans>
                </FormLabel>
                <InfoIcon content={notificationHints[notificationInfoMode]} />
              </div>
              <FormControl>
                <Switch
                  checked={field.value}
                  thumbIcon={notify.thumbIcon}
                  onCheckedChange={handleNotifyChange}
                  disabled={disabled || notify.disabled}
                />
              </FormControl>
            </div>
            <FormMessage />
          </FormItem>
        )}
      />
    </FormGroup>
  );
});
