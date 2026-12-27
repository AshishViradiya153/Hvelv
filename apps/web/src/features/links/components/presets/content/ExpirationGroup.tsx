"use client";

import { memo, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { useFormContext } from "react-hook-form";

import { DateTimeField } from "@/components/common/forms/DateTimeField";
import { FormGroup } from "@/components/common/forms/FormGroup";
import { PowerIcon, type FeatureLock } from "@/features/billing";
import type { LinkSettingsValues } from "@/features/links/components/schemas/linkSettingsSchema";

interface ExpirationGroupProps {
  disabled?: boolean | undefined;
  hideTitle?: boolean | undefined;
  collapsible?: boolean | undefined;
  lock?: FeatureLock | undefined;
}

export const ExpirationGroup = memo(function ExpirationGroup({
  disabled = false,
  hideTitle = false,
  collapsible = true,
  lock,
}: ExpirationGroupProps) {
  const { control } = useFormContext<LinkSettingsValues>();
  const { t } = useLingui();
  const [minDate] = useState(() => new Date());
  const locked = Boolean(lock?.locked);
  const awaiting = lock != null && !lock.ready;

  return (
    <FormGroup
      title={t`Expiration`}
      description={t`Set the exact date and time when the link should expire`}
      hideTitle={hideTitle}
      collapsible={collapsible}
    >
      <div
        className="relative"
        role={locked ? "button" : undefined}
        tabIndex={locked ? 0 : undefined}
        onClick={
          locked
            ? (e) => {
                e.preventDefault();
                lock?.guard(() => undefined);
              }
            : undefined
        }
        onKeyDown={
          locked
            ? (e) => {
                if (
                  e.key === "Enter" ||
                  e.key === " " ||
                  e.key === "Spacebar"
                ) {
                  e.preventDefault();
                  lock?.guard(() => undefined);
                }
              }
            : undefined
        }
      >
        <DateTimeField
          control={control}
          name="expiresAt"
          label={t`Expires At`}
          description={t`The link will expire at this exact date and time`}
          minDate={minDate}
          disabled={disabled || locked || awaiting}
        />
        {locked ? (
          <PowerIcon className="text-primary pointer-events-none absolute top-0 right-0 size-3.5" />
        ) : null}
      </div>
    </FormGroup>
  );
});
