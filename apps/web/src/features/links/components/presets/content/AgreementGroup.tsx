"use client";

import { memo, useCallback, useEffect, type JSX } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { useFormContext, useWatch } from "react-hook-form";

import { Button } from "@hvelv/ui/components/button";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { FileText, Plus } from "@hvelv/ui/components/icons";
import { InfoIcon } from "@hvelv/ui/components/infoIcon";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import { FormGroup } from "@/components/common/forms/FormGroup";
import { ToggleField } from "@/components/common/forms/ToggleField";
import { featureToggle, type FeatureLock } from "@/features/billing";
import { useAgreementsPicker, type AgreementOption } from "@/features/content";
import type { LinkSettingsValues } from "@/features/links/components/schemas/linkSettingsSchema";
import { useOrgIdentity } from "@/features/organization";

interface AgreementGroupProps {
  agreements: AgreementOption[];
  organizationSlug: string;
  hideTitle?: boolean | undefined;
  collapsible?: boolean | undefined;
  disabled?: boolean | undefined;
  lock?: FeatureLock | undefined;
}

export const AgreementGroup = memo(function AgreementGroup({
  agreements: agreementsProp,
  organizationSlug,
  hideTitle = false,
  collapsible = true,
  disabled = false,
  lock,
}: AgreementGroupProps) {
  const { control, setValue } = useFormContext<LinkSettingsValues>();
  const { t } = useLingui();
  const router = useRouter();
  const agreement = featureToggle(lock);
  const { organization } = useOrgIdentity();

  const [agreementEnabled, selectedAgreementId] = useWatch({
    control,
    name: ["enableAgreement", "agreementId"],
  });

  // The picker owns its server-searched list; callers' base list is only a
  // fallback while the query settles or when the picker is disabled.
  const {
    agreements: searchedAgreements,
    search: agreementSearch,
    setSearch,
    isPending: agreementsPending,
  } = useAgreementsPicker(
    organizationSlug,
    Boolean(agreementEnabled),
    organization?.id,
    selectedAgreementId ? [selectedAgreementId] : undefined,
  );
  const agreements =
    searchedAgreements.length > 0 || agreementSearch.trim().length > 0
      ? searchedAgreements
      : agreementsProp;

  useEffect(() => {
    if (agreementEnabled) {
      setValue("emailProtected", true, { shouldValidate: true });
    }
  }, [agreementEnabled, setValue]);

  const handleCreateAgreement = useCallback(() => {
    router.push(`/organization/${organizationSlug}/agreements`);
  }, [router, organizationSlug]);

  return (
    <FormGroup
      title={t`Agreement`}
      description={t`Require viewers to accept an agreement before accessing the link`}
      hideTitle={hideTitle}
      collapsible={collapsible}
    >
      <ToggleField
        control={control}
        name={"enableAgreement"}
        label={t`Require Agreement`}
        tooltip={t`Viewers must accept the agreement before they can view the content. Enabling this requires email protection.`}
        disabled={disabled || agreement.disabled}
        thumbIcon={agreement.thumbIcon}
        onCheckedChange={agreement.onCheckedChange}
      />

      <FormField
        control={control}
        name={"enableAgreement"}
        render={({ field: enableField }) => {
          if (!enableField.value) {
            return <></>;
          }

          return (
            <FormField
              control={control}
              name={"agreementId"}
              render={({ field: agreementField }) => {
                const hasSelectedButNotInList =
                  agreementField.value &&
                  !agreements.some((a) => a.id === agreementField.value);

                if (
                  !agreementsPending &&
                  agreementSearch.trim().length === 0 &&
                  agreements.length === 0 &&
                  !hasSelectedButNotInList
                ) {
                  return (
                    <FormItem>
                      <div className="bg-muted rounded-lg border p-4">
                        <div className="flex items-start gap-3">
                          <div className="bg-primary/10 flex h-10 w-10 shrink-0 items-center justify-center rounded-md">
                            <FileText className="text-primary h-5 w-5" />
                          </div>
                          <div className="flex-1">
                            <h4 className="text-foreground mb-1 text-sm font-medium">
                              {t`No agreements available`}
                            </h4>
                            <p className="text-muted-foreground mb-3 text-sm">
                              {t`Create an agreement to require viewers to accept terms before accessing the link.`}
                            </p>
                            <Button
                              type="button"
                              variant="outline"
                              onClick={handleCreateAgreement}
                              icon={<Plus className="h-4 w-4" />}
                              text={t`Create Agreement`}
                            />
                          </div>
                        </div>
                      </div>
                    </FormItem>
                  );
                }

                return (
                  <FormItem>
                    <div className="flex items-center justify-between">
                      <FormLabel>
                        <div className="flex items-center gap-2">
                          <span>{t`Select Agreement`}</span>
                          <span className="text-destructive">*</span>
                          <InfoIcon
                            content={t`Choose which agreement viewers must accept before accessing the link`}
                            size={14}
                          />
                        </div>
                      </FormLabel>
                      <Link
                        href={`/organization/${organizationSlug}/agreements`}
                        className="text-primary hover:text-primary/80 text-xs underline"
                      >
                        {t`Manage`}
                      </Link>
                    </div>
                    {hasSelectedButNotInList && (
                      <div className="bg-warning/10 text-warning border-warning/20 mb-2 rounded-md border p-3 text-sm">
                        <p>
                          {t`The currently selected agreement is archived or no longer available. Please select a different agreement.`}
                        </p>
                      </div>
                    )}
                    <FormControl>
                      <DropdownSelect
                        value={agreementField.value || null}
                        placeholder={t`Select an agreement`}
                        disabled={disabled}
                        triggerClassName={
                          !agreementField.value && enableField.value
                            ? "border-destructive"
                            : undefined
                        }
                        onSearchChange={setSearch}
                        options={agreements.map((agreementItem) => {
                          return {
                            value: agreementItem.id,
                            label: `${agreementItem.name}${agreementItem.isArchived ? ` (${t`Archived`})` : ""}`,
                            keywords: [agreementItem.name, agreementItem.id],
                            disabled: agreementItem.isArchived,
                          };
                        })}
                        onValueChange={(value) => {
                          agreementField.onChange(value || undefined);
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                );
              }}
            />
          );
        }}
      />
    </FormGroup>
  );
}) as (props: AgreementGroupProps) => JSX.Element;
