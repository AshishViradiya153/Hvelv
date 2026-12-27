"use client";

import { useLingui } from "@lingui/react/macro";

import { Checkbox } from "@hvelv/ui/components/checkbox";

export function DownloadNotifyOptIn({
  id,
  checked,
  onCheckedChange,
  knownEmail,
}: {
  id: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  knownEmail?: string | null | undefined;
}) {
  const { t } = useLingui();
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-start gap-2 py-0.5"
    >
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(v) => onCheckedChange(v === true)}
        className="mt-0.5"
      />
      <span className="text-sm">
        <span className="font-medium">{t`Notify me by email`}</span>
        <span className="text-muted-foreground block text-xs">
          {t`You'll get a reminder when it's ready.`}
        </span>
        {knownEmail ? (
          <span className="text-muted-foreground block text-xs">
            {knownEmail}
          </span>
        ) : null}
      </span>
    </label>
  );
}
