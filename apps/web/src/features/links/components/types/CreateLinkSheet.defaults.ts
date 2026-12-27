import type { UseFormReturn } from "react-hook-form";
import type { z } from "zod";

import type { AdvancedGate } from "@/features/billing";
import type { AgreementOption } from "@/features/content";

import type { createLinkSchema } from "../schemas/CreateLinkSheet.schema";

export type LinkValues = z.infer<ReturnType<typeof createLinkSchema>>;

const LINK_FORM_IDENTITY_KEYS = new Set<keyof LinkValues>([
  "name",
  "key",
  "domainId",
  "groupId",
  "tagIds",
  "viewOrientation",
]);

export function preserveTypedLinkName(
  typedName: string | null | undefined,
  defaultName = "",
): string {
  const trimmed = typedName?.trim();
  return trimmed ? trimmed : defaultName;
}

export function applyLinkFormValues(
  form: UseFormReturn<LinkValues>,
  merged: LinkValues,
) {
  for (const key of Object.keys(merged) as (keyof LinkValues)[]) {
    if (LINK_FORM_IDENTITY_KEYS.has(key)) {
      if (key === "name") {
        if (preserveTypedLinkName(form.getValues("name"))) continue;
      } else if (key === "tagIds") {
        const tags = form.getValues("tagIds");
        if (tags && tags.length > 0) continue;
      } else {
        const live = form.getValues(key);
        if (live != null && live !== "") continue;
      }
    }
    const nextVal = merged[key];
    if (!Object.is(form.getValues(key), nextVal)) {
      form.setValue(key, nextVal, {
        shouldDirty: false,
        shouldValidate: false,
      });
    }
  }
}

export interface CreateLinkSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (() => void) | undefined;
  documentId?: string | undefined;
  dataRoomId?: string | undefined;
  organizationSlug: string;
  organizationId: string;
  linkPresets: Array<{ id: string; name: string; isDefault: boolean }>;
  agreements: AgreementOption[];
  linkId?: string | undefined;
  mode?: "create" | "edit" | "duplicate" | undefined;
  audienceType?: "GENERAL" | "GROUP" | "TEAM" | undefined;
  groupId?: string | undefined;
  viewOrientation?: "HORIZONTAL" | "VERTICAL" | undefined;
  documentType?: string | null | undefined;
  documentDownloadOnly?: boolean | undefined;
  fileRequestMode?: boolean | undefined;
  advGate?: AdvancedGate | undefined;
}

export function buildDefaultValues(
  documentDownloadOnly?: boolean,
  preSelectedGroupId?: string,
  propViewOrientation?: "HORIZONTAL" | "VERTICAL",
  fileRequestMode?: boolean,
): LinkValues {
  return {
    name: "",
    description: "",
    presetId: "",
    brandKitId: "",
    tagIds: [],
    emailProtected: true,
    // Collect links default both email protection + authentication on.
    emailAuthenticated: Boolean(fileRequestMode),
    allowDownload: documentDownloadOnly ?? false,
    enableNotification: false,
    enablePassword: false,
    password: "",
    enableScreenshotProtection: false,
    enableScreenFencing: false,
    enableSearch: false,
    expiresAt: undefined,
    enableAllowList: false,
    allowList: "",
    enableDenyList: false,
    denyList: "",
    enableCustomMetaTag: false,
    enableEmbed: false,
    metaTitle: "",
    metaDescription: "",
    metaImage: "",
    metaFavicon: "",
    enableAgreement: false,
    agreementId: undefined,
    enableWatermark: false,
    watermarkConfigId: "",
    watermarkText: "",
    watermarkImage: undefined,
    watermarkIsTiled: false,
    watermarkPosition: "center",
    watermarkRotation: 45,
    watermarkColor: "#000000",
    watermarkFontSize: 12,
    watermarkOpacity: 0.5,
    watermarkFontFamily: "helvetica" as const,
    watermarkApplyOn: "both" as const,
    enableCustomFields: false,
    customFields: [],
    groupId: preSelectedGroupId || undefined,
    viewOrientation: propViewOrientation ?? "HORIZONTAL",
    domainId: undefined,
    key: undefined,
    pauseWhenMuted: false,
    disablePlaybackSpeedChange: false,
    disableFastForward: false,
    enableIndexFile: false,
  };
}
