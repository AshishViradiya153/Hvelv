"use client";

import { memo, useMemo } from "react";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useFormContext, useWatch } from "react-hook-form";

import {
  accessListConflicts,
  parseAccessInput,
} from "@hvelv/shared/lib/accessList";
import { AccessListComposer } from "@hvelv/ui/components/accessListComposer";
import { CsvAccessListImport } from "@hvelv/ui/components/csvAccessListImport/index";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";

import {
  mergeAccessListItems,
  useCsvImportCopy,
} from "@/components/common/csvImportCopy";
import { FormGroup } from "@/components/common/forms/FormGroup";
import { ToggleField } from "@/components/common/forms/ToggleField";
import { featureToggle, type FeatureLock } from "@/features/billing";
import type { LinkSettingsValues } from "@/features/links/components/schemas/linkSettingsSchema";
import { AccessListValidation } from "@/features/sharing";

interface AccessListsGroupProps {
  disabled?: boolean | undefined;
  hideTitle?: boolean | undefined;
  collapsible?: boolean | undefined;
  hideBlockList?: boolean | undefined;
  lock?: FeatureLock | undefined;
}

const FIELD_NAMES = {
  enableAllowList: "enableAllowList",
  enableDenyList: "enableDenyList",
  allowList: "allowList",
  denyList: "denyList",
} as const;

function AllowListConflictWarning({ conflicts }: { conflicts: string[] }) {
  if (conflicts.length === 0) {
    return null;
  }

  return (
    <div className="text-warning mt-1 text-xs font-medium">
      <Trans>
        ⚠️ Warning:{" "}
        <Plural
          value={conflicts.length}
          one="# item also appears in the block list."
          other="# items also appear in the block list."
        />{" "}
        Block list takes precedence.
      </Trans>
    </div>
  );
}

function DenyListConflictWarning({ conflicts }: { conflicts: string[] }) {
  if (conflicts.length === 0) {
    return null;
  }

  return (
    <div className="text-warning mt-1 text-xs font-medium">
      <Trans>
        ⚠️ Warning:{" "}
        <Plural
          value={conflicts.length}
          one="# item also appears in the allow list."
          other="# items also appear in the allow list."
        />{" "}
        Block list takes precedence.
      </Trans>
    </div>
  );
}

export const AccessListsGroup = memo(function AccessListsGroup({
  disabled = false,
  hideTitle = false,
  collapsible = true,
  hideBlockList = false,
  lock,
}: AccessListsGroupProps) {
  const { control } = useFormContext<LinkSettingsValues>();
  const { t } = useLingui();
  const csvImportCopy = useCsvImportCopy();
  const lists = featureToggle(lock);

  const [enableAllowList, enableDenyList, allowList, denyList] = useWatch({
    control,
    name: [
      FIELD_NAMES.enableAllowList,
      FIELD_NAMES.enableDenyList,
      FIELD_NAMES.allowList,
      FIELD_NAMES.denyList,
    ],
  });
  const allowListValue = allowList ?? "";
  const denyListValue = denyList ?? "";

  const allowListEntries = useMemo(
    () => parseAccessInput(allowListValue),
    [allowListValue],
  );

  const denyListEntries = useMemo(
    () => parseAccessInput(denyListValue),
    [denyListValue],
  );

  const conflicts = useMemo(() => {
    if (!enableAllowList || !enableDenyList) return [];
    return accessListConflicts(allowListValue, denyListValue);
  }, [enableAllowList, enableDenyList, allowListValue, denyListValue]);

  return (
    <FormGroup
      title={t`Allow & Block Lists`}
      description={t`Control which specific viewers can or cannot access the link`}
      hideTitle={hideTitle}
      collapsible={collapsible}
    >
      <ToggleField
        control={control}
        name={FIELD_NAMES.enableAllowList}
        label={t`Enable Allow List`}
        description={t`Only allow specified email addresses or domains to access the link`}
        disabled={disabled || lists.disabled}
        thumbIcon={lists.thumbIcon}
        onCheckedChange={lists.onCheckedChange}
      />
      {enableAllowList && (
        <FormField
          control={control}
          name={FIELD_NAMES.allowList}
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                <Trans>Allowed Emails & Domains</Trans>
              </FormLabel>
              <p className="text-muted-foreground text-xs">
                <Trans>
                  Add email addresses or domains. Press Enter after each entry,
                  or paste a comma-separated list.
                </Trans>
              </p>
              <FormControl>
                <AccessListComposer
                  id="link-allow-list"
                  value={field.value ?? ""}
                  onChange={field.onChange}
                  disabled={disabled || Boolean(lock?.locked)}
                  placeholder={t`user@example.com or @example.com`}
                  editorAriaLabel={t`Allowed emails and domains`}
                />
              </FormControl>
              <CsvAccessListImport
                onImport={(items) =>
                  field.onChange(mergeAccessListItems(field.value ?? "", items))
                }
                disabled={disabled || Boolean(lock?.locked)}
                copy={csvImportCopy}
              />
              <div className="flex items-start justify-between gap-2 text-xs">
                <p className="text-muted-foreground">
                  <Trans>Domains use @ prefix (e.g. @example.com).</Trans>
                </p>
                <AccessListValidation data={allowListEntries} />
              </div>
              <AllowListConflictWarning conflicts={conflicts} />
              <FormMessage />
            </FormItem>
          )}
        />
      )}

      {!hideBlockList && (
        <>
          <ToggleField
            control={control}
            name={FIELD_NAMES.enableDenyList}
            label={t`Enable Block List`}
            description={t`Block specified email addresses or domains from accessing the link`}
            disabled={disabled || lists.disabled}
            thumbIcon={lists.thumbIcon}
            onCheckedChange={lists.onCheckedChange}
          />
          {enableDenyList && (
            <FormField
              control={control}
              name={FIELD_NAMES.denyList}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    <Trans>Blocked Emails & Domains</Trans>
                  </FormLabel>
                  <p className="text-muted-foreground text-xs">
                    <Trans>
                      Add email addresses or domains. Press Enter after each
                      entry, or paste a comma-separated list.
                    </Trans>
                  </p>
                  <FormControl>
                    <AccessListComposer
                      id="link-deny-list"
                      value={field.value ?? ""}
                      onChange={field.onChange}
                      disabled={disabled || Boolean(lock?.locked)}
                      placeholder={t`user@example.com or @example.com`}
                      editorAriaLabel={t`Blocked emails and domains`}
                    />
                  </FormControl>
                  <CsvAccessListImport
                    onImport={(items) =>
                      field.onChange(
                        mergeAccessListItems(field.value ?? "", items),
                      )
                    }
                    disabled={disabled || Boolean(lock?.locked)}
                    copy={csvImportCopy}
                  />
                  <div className="flex items-start justify-between gap-2 text-xs">
                    <p className="text-muted-foreground">
                      <Trans>Domains use @ prefix (e.g. @example.com).</Trans>
                    </p>
                    <AccessListValidation data={denyListEntries} />
                  </div>
                  <DenyListConflictWarning conflicts={conflicts} />
                  <FormMessage />
                </FormItem>
              )}
            />
          )}
        </>
      )}
    </FormGroup>
  );
});
