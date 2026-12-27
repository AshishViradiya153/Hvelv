import * as z from "zod";

import { REGION_CODES } from "@/lib/utils/regionMapping";
import { isReservedSlug } from "@/lib/utils/text/slug";

export type OrgFormMsgs = {
  organizationNameRequired: string;
  organizationNameMin: string;
  organizationNameMax: string;
  organizationUrlRequired: string;
  organizationUrlMin: string;
  organizationUrlMax: string;
  organizationUrlReserved: string;
  industryTypeRequired: string;
  customIndustryTypeRequired: string;
};

export function orgFormSchema(messages: OrgFormMsgs) {
  return z
    .object({
      workspaceName: z
        .string()
        .min(1, messages.organizationNameRequired)
        .min(2, messages.organizationNameMin)
        .max(50, messages.organizationNameMax)
        .trim(),
      workspaceSlug: z
        .string()
        .min(1, messages.organizationUrlRequired)
        .min(2, messages.organizationUrlMin)
        .max(48, messages.organizationUrlMax)
        .refine((slug) => !isReservedSlug(slug), {
          error: messages.organizationUrlReserved,
        }),
      region: z.enum(REGION_CODES),
      industryType: z.string().min(1, messages.industryTypeRequired),
      customIndustryType: z.string().optional(),
    })
    .refine(
      (data) => {
        if (data.industryType === "Other") {
          return (
            data.customIndustryType &&
            data.customIndustryType.trim().length >= 2
          );
        }
        return true;
      },
      {
        error: messages.customIndustryTypeRequired,
        path: ["customIndustryType"],
      },
    );
}

export type OrgValues = z.infer<ReturnType<typeof orgFormSchema>>;

export function orgMetadataFromForm(data: OrgValues) {
  return {
    region: data.region,
    industryType:
      data.industryType === "Other"
        ? data.customIndustryType
        : data.industryType,
    customType: data.industryType === "Other" ? data.customIndustryType : null,
  };
}
