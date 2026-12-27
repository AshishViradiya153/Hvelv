"use client";

import { useLingui } from "@lingui/react/macro";
import { useFormContext } from "react-hook-form";

import { FormGroup } from "@/components/common/forms/FormGroup";
import { ToggleField } from "@/components/common/forms/ToggleField";
import { featureToggle, type FeatureLock } from "@/features/billing";
import type { LinkSettingsValues } from "@/features/links/components/schemas/linkSettingsSchema";

interface ScreenFencingGroupProps {
  disabled?: boolean | undefined;
  hideTitle?: boolean | undefined;
  collapsible?: boolean | undefined;
  hideForFileRequest?: boolean | undefined;
  lock?: FeatureLock | undefined;
}

export function ScreenFencingGroup({
  disabled = false,
  hideTitle = false,
  collapsible = true,
  hideForFileRequest = false,
  lock,
}: ScreenFencingGroupProps) {
  const { control } = useFormContext<LinkSettingsValues>();
  const { t } = useLingui();
  const screenFencing = featureToggle(lock);

  if (hideForFileRequest) return null;

  return (
    <FormGroup
      title={t`Screen Fencing`}
      description={t`Cover the page with a veil. Only a full-width strip around the cursor or finger stays readable.`}
      hideTitle={hideTitle}
      collapsible={collapsible}
    >
      <ToggleField
        control={control}
        name={"enableScreenFencing"}
        label={t`Screen Fencing`}
        description={t`Make screenshots and recordings far less useful.`}
        disabled={disabled || screenFencing.disabled}
        thumbIcon={screenFencing.thumbIcon}
        onCheckedChange={screenFencing.onCheckedChange}
      />
    </FormGroup>
  );
}
