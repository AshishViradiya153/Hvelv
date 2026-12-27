"use client";

import { useLingui } from "@lingui/react/macro";
import { useFormContext } from "react-hook-form";

import { FormGroup } from "@/components/common/forms/FormGroup";
import { ToggleField } from "@/components/common/forms/ToggleField";
import { featureToggle, type FeatureLock } from "@/features/billing";

interface DataroomUploadGroupProps {
  lock?: FeatureLock | undefined;
  disabled?: boolean | undefined;
  hideTitle?: boolean | undefined;
  collapsible?: boolean | undefined;
}

export function DataroomUploadGroup({
  lock,
  disabled = false,
  hideTitle = false,
  collapsible = true,
}: DataroomUploadGroupProps) {
  const { control } = useFormContext<{ viewerUploadEnabled: boolean }>();
  const { t } = useLingui();
  const toggle = featureToggle(lock);

  return (
    <FormGroup
      title={t`Viewer uploads`}
      description={t`Let viewers upload files. Applies to dataroom links only.`}
      hideTitle={hideTitle}
      collapsible={collapsible}
    >
      <ToggleField
        control={control}
        name={"viewerUploadEnabled"}
        label={t`Enable viewer uploads`}
        description={t`Links created with this preset allow uploads. The target folder is chosen per link.`}
        disabled={disabled || toggle.disabled}
        thumbIcon={toggle.thumbIcon}
        onCheckedChange={toggle.onCheckedChange}
      />
    </FormGroup>
  );
}
