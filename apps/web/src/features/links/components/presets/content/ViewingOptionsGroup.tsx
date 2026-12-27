"use client";

import { useLingui } from "@lingui/react/macro";
import { useFormContext } from "react-hook-form";

import { FormGroup } from "@/components/common/forms/FormGroup";
import { ToggleField } from "@/components/common/forms/ToggleField";
import { featureToggle, type FeatureLock } from "@/features/billing";
import type { LinkSettingsValues } from "@/features/links/components/schemas/linkSettingsSchema";

interface ViewingOptionsGroupProps {
  disabled?: boolean | undefined;
  hideTitle?: boolean | undefined;
  collapsible?: boolean | undefined;
  lock?: FeatureLock | undefined;
}

export function ViewingOptionsGroup({
  disabled = false,
  hideTitle = false,
  collapsible = true,
  lock,
}: ViewingOptionsGroupProps) {
  const { control } = useFormContext<LinkSettingsValues>();
  const { t } = useLingui();
  const search = featureToggle(lock);

  return (
    <FormGroup
      title={t`Viewing options`}
      description={t`Control how viewers read the document`}
      hideTitle={hideTitle}
      collapsible={collapsible}
    >
      <ToggleField
        control={control}
        name={"enableSearch"}
        label={t`In-document text search`}
        description={t`Allow viewers to search for text within the document`}
        disabled={disabled || search.disabled}
        thumbIcon={search.thumbIcon}
        onCheckedChange={search.onCheckedChange}
      />
    </FormGroup>
  );
}
