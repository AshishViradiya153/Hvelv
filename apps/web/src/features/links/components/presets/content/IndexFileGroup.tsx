"use client";

import { useLingui } from "@lingui/react/macro";
import { useFormContext } from "react-hook-form";

import { FormGroup } from "@/components/common/forms/FormGroup";
import { ToggleField } from "@/components/common/forms/ToggleField";
import { featureToggle, type FeatureLock } from "@/features/billing";

interface IndexFileGroupProps {
  lock?: FeatureLock | undefined;
  disabled?: boolean | undefined;
  hideTitle?: boolean | undefined;
  collapsible?: boolean | undefined;
  description?: string | undefined;
}

export function IndexFileGroup({
  lock,
  disabled = false,
  hideTitle = false,
  collapsible = true,
  description,
}: IndexFileGroupProps) {
  const { control } = useFormContext<{
    enableIndexFile?: boolean | undefined;
  }>();
  const { t } = useLingui();
  const toggle = featureToggle(lock);

  return (
    <FormGroup
      title={t`Index file download`}
      description={
        description ??
        t`Allow viewers to download the dataroom index (Excel/CSV/JSON).`
      }
      hideTitle={hideTitle}
      collapsible={collapsible}
    >
      <ToggleField
        control={control}
        name={"enableIndexFile"}
        label={t`Enable index file download`}
        description={t`Show the Index button in the viewer for this dataroom link.`}
        disabled={disabled || toggle.disabled}
        thumbIcon={toggle.thumbIcon}
        onCheckedChange={toggle.onCheckedChange}
      />
    </FormGroup>
  );
}
