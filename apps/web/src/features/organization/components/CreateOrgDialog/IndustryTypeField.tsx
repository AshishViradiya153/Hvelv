"use client";

import { Input } from "@hvelv/ui/components/input";
import { Label } from "@hvelv/ui/components/label";
import { InfoTooltip } from "@hvelv/ui/components/tooltip";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import { ORG_TYPES } from "@/lib/constants/orgTypes";
import { ErrorMessage, FormField } from "@/lib/schemas/organizationFormFields";

import type { CreateOrgForm } from "./useCreateOrgForm";

export function IndustryTypeField({ orgForm }: { orgForm: CreateOrgForm }) {
  return (
    <>
      <FormField>
        <div className="flex items-center justify-between">
          <Label htmlFor="organization-type">
            {orgForm.formMessages.industryTypeLabel}
          </Label>
          <InfoTooltip content={orgForm.formMessages.industryTypeTooltip} />
        </div>
        <DropdownSelect
          value={orgForm.industryType}
          placeholder={orgForm.formMessages.industryTypePlaceholder}
          triggerClassName="h-9"
          options={ORG_TYPES.map((type) => ({
            value: type,
            label: type,
          }))}
          onValueChange={(value) => {
            if (!value) return;
            orgForm.form.setValue("industryType", value);
            if (value !== "Other") {
              orgForm.form.setValue("customIndustryType", "");
            }
          }}
        />
        <ErrorMessage
          error={orgForm.form.formState.errors.industryType?.message}
        />
      </FormField>

      {orgForm.industryType === "Other" && (
        <FormField>
          <Label htmlFor="custom-industry-type">
            {orgForm.formMessages.customIndustryTypeLabel}
          </Label>
          <Input
            id="custom-industry-type"
            placeholder={orgForm.formMessages.industryPlaceholder}
            {...orgForm.form.register("customIndustryType")}
          />
          <ErrorMessage
            error={orgForm.form.formState.errors.customIndustryType?.message}
          />
        </FormField>
      )}
    </>
  );
}
