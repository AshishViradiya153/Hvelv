"use client";

import { useCallback, useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { useFormContext, useWatch } from "react-hook-form";

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { Eye, EyeOff } from "@hvelv/ui/components/icons";
import { InfoIcon } from "@hvelv/ui/components/infoIcon";
import { Input } from "@hvelv/ui/components/input";

import { FormGroup } from "@/components/common/forms/FormGroup";
import { ToggleField } from "@/components/common/forms/ToggleField";
import { featureToggle, type FeatureLock } from "@/features/billing";
import type { LinkSettingsValues } from "@/features/links/components/schemas/linkSettingsSchema";

interface SecurityGroupProps {
  disabled?: boolean | undefined;
  hideTitle?: boolean | undefined;
  collapsible?: boolean | undefined;
  hideScreenshotProtection?: boolean | undefined;
  isEditing?: boolean | undefined;
  lock?: FeatureLock | undefined;
}

export function SecurityGroup({
  disabled = false,
  hideTitle = false,
  collapsible = true,
  hideScreenshotProtection = false,
  isEditing = false,
  lock,
}: SecurityGroupProps) {
  const { control } = useFormContext<LinkSettingsValues>();
  const { t } = useLingui();
  const screenshot = featureToggle(lock);
  const enablePassword = useWatch({
    control,
    name: "enablePassword",
    defaultValue: false,
  });

  const [showPassword, setShowPassword] = useState(false);

  const toggleShowPassword = useCallback(() => {
    setShowPassword((prev) => !prev);
  }, []);

  return (
    <FormGroup
      title={t`Security`}
      description={t`Passwords and screenshot deterrence for this link`}
      hideTitle={hideTitle}
      collapsible={collapsible}
    >
      <ToggleField
        control={control}
        name={"enablePassword"}
        label={t`Password Protection`}
        description={t`Require a password to access the link`}
        disabled={disabled}
      />
      {enablePassword && (
        <FormField
          control={control}
          name={"password"}
          render={({ field }) => (
            <FormItem>
              <div className="flex items-center gap-1.5">
                <FormLabel>
                  <Trans>Password</Trans>
                </FormLabel>
                <InfoIcon
                  content={
                    isEditing
                      ? t`Leave blank to keep the current password. Enter a new password to change it. Passwords cannot be shown again after they are saved.`
                      : t`Set a password viewers must enter. Save it now. It cannot be shown again after the link is created.`
                  }
                />
              </div>
              <FormControl>
                <div className="relative">
                  <Input
                    {...field}
                    type={showPassword ? "text" : "password"}
                    placeholder={
                      isEditing
                        ? t`Leave blank to keep current password`
                        : t`Enter password`
                    }
                    disabled={disabled}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={toggleShowPassword}
                    disabled={disabled}
                    className="text-muted-foreground hover:text-foreground absolute top-1/2 right-3 -translate-y-1/2 transition-colors"
                    aria-label={
                      showPassword ? t`Hide password` : t`Show password`
                    }
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      )}
      {!hideScreenshotProtection && (
        <ToggleField
          control={control}
          name={"enableScreenshotProtection"}
          label={t`Screenshot deterrence`}
          description={t`Discourage screenshots with overlays. Not bulletproof against OS-level capture.`}
          disabled={disabled || screenshot.disabled}
          thumbIcon={screenshot.thumbIcon}
          onCheckedChange={screenshot.onCheckedChange}
        />
      )}
    </FormGroup>
  );
}
