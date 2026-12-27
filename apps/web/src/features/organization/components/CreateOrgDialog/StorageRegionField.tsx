"use client";

import Link from "next/link";

import {
  HVELV_BOOKING_URL,
  MULTI_REGION_HOSTING_URL,
} from "@hvelv/shared/lib/brand";
import { Label } from "@hvelv/ui/components/label";
import { InfoTooltip } from "@hvelv/ui/components/tooltip";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import { FormField } from "@/lib/schemas/organizationFormFields";
import { REGION_OPTIONS, type RegionCode } from "@/lib/utils/regionMapping";

import type { CreateOrgForm } from "./useCreateOrgForm";

export function StorageRegionField({ orgForm }: { orgForm: CreateOrgForm }) {
  return (
    <FormField>
      <div className="flex items-center justify-between">
        <Label htmlFor="workspace-region">
          {orgForm.formMessages.storageRegionLabel}
        </Label>
        <InfoTooltip content={orgForm.formMessages.storageRegionTooltip} />
      </div>
      <DropdownSelect
        value={orgForm.form.watch("region")}
        placeholder={
          orgForm.isLoadingRegion
            ? orgForm.formMessages.detectingLocation
            : orgForm.formMessages.selectRegion
        }
        disabled={orgForm.isLoadingRegion}
        triggerClassName="h-9"
        options={[...REGION_OPTIONS]}
        onValueChange={(value) => {
          if (!value) return;
          orgForm.form.setValue("region", value as RegionCode, {
            shouldDirty: true,
            shouldValidate: true,
          });
        }}
      />
      <p className="text-muted-foreground text-xs">
        {orgForm.formMessages.regionHostingBefore}{" "}
        <strong className="text-foreground font-semibold">
          {orgForm.formMessages.regionHostingDocuments}
        </strong>{" "}
        {orgForm.formMessages.regionHostingAfter}{" "}
        <Link
          href={MULTI_REGION_HOSTING_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="text-inherit underline"
        >
          {orgForm.formMessages.learnMore}
        </Link>{" "}
        {orgForm.formMessages.aboutRegionsOr}{" "}
        <Link
          href={HVELV_BOOKING_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="text-inherit underline"
        >
          {orgForm.formMessages.contactUs}
        </Link>
        .
      </p>
    </FormField>
  );
}
