"use client";

import Link from "next/link";
import { useLingui } from "@lingui/react/macro";
import type { Control } from "react-hook-form";

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { TagMultiSelect } from "@hvelv/ui/components/tagMultiSelect";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import { BrandKitSelect } from "@/features/links/components/fields/BrandKitSelect";
import type { LinkValues } from "@/features/links/components/types/CreateLinkSheet.defaults";
import { useBrandKits } from "@/features/organization";
import { useGroups } from "@/features/sharing";
import { useCreateTagOption } from "@/features/tags";
import { orgSettingsUrl } from "@/lib/utils/routes/settingsRoutes";

type LinkIdentityFieldsProps = {
  control: Control<LinkValues>;
  organizationSlug: string;
  isBusy: boolean;
  fileRequestMode: boolean;
  audienceType: "GENERAL" | "GROUP" | "TEAM";
  groups: ReturnType<typeof useGroups>["groups"];
  linkPresets: Array<{
    id: string;
    name: string;
    isDefault: boolean | null;
  }>;
  isLoadingPreset: boolean;
  onPresetChange: (id: string | undefined) => void;
  brandKits: ReturnType<typeof useBrandKits>["brandKits"];
  tagOptions: ReturnType<typeof useCreateTagOption>["tagOptions"];
  onCreateTag: ReturnType<typeof useCreateTagOption>["handleCreateTag"];
};

export function LinkIdentityFields({
  control,
  organizationSlug,
  isBusy,
  fileRequestMode,
  audienceType,
  groups,
  linkPresets,
  isLoadingPreset,
  onPresetChange,
  brandKits,
  tagOptions,
  onCreateTag,
}: LinkIdentityFieldsProps) {
  const { t } = useLingui();

  return (
    <>
      {!fileRequestMode && audienceType === "GROUP" ? (
        <FormField
          control={control}
          name="groupId"
          render={({ field }) => (
            <FormItem className="w-full">
              <FormLabel>{t`Group`}</FormLabel>
              <FormControl>
                <DropdownSelect
                  value={field.value || null}
                  placeholder={t`Select a group`}
                  disabled={isBusy}
                  options={
                    groups.length === 0
                      ? [
                          {
                            value: "__none__",
                            label: t`No groups available`,
                            disabled: true,
                          },
                        ]
                      : groups.map((group) => ({
                          value: group.id,
                          label: group.name,
                          keywords: [group.name, group.id],
                        }))
                  }
                  onValueChange={(value) => field.onChange(value || undefined)}
                />
              </FormControl>
              <FormMessage />
              <p className="text-muted-foreground text-xs">
                {t`Groups allow you to manage viewer access.`}
              </p>
            </FormItem>
          )}
        />
      ) : null}

      <FormField
        control={control}
        name="presetId"
        render={({ field }) => (
          <FormItem className="w-full">
            <div className="flex items-center justify-between">
              <FormLabel>{t`Preset`}</FormLabel>
              <Link
                href={orgSettingsUrl(organizationSlug, "linkpreset")}
                className="text-primary hover:text-primary/80 text-xs underline"
              >
                {t`Manage`}
              </Link>
            </div>
            <DropdownSelect
              value={field.value || null}
              placeholder={t`Select a preset (optional)`}
              disabled={isBusy || isLoadingPreset}
              options={
                linkPresets.length === 0
                  ? [
                      {
                        value: "__none__",
                        label: t`No presets available`,
                        disabled: true,
                      },
                    ]
                  : linkPresets.map((preset) => {
                      const presetName = preset.name;
                      return {
                        value: preset.id,
                        label: preset.isDefault
                          ? t`${presetName} (Default)`
                          : presetName,
                        keywords: [presetName, preset.id],
                      };
                    })
              }
              onValueChange={(value) => onPresetChange(value || undefined)}
            />
            <FormMessage />
            {isLoadingPreset ? (
              <p className="text-muted-foreground text-xs">
                {t`Loading preset`}
              </p>
            ) : null}
          </FormItem>
        )}
      />

      <FormField
        control={control}
        name="brandKitId"
        render={({ field }) => (
          <FormItem className="w-full">
            <div className="flex items-center justify-between">
              <FormLabel>{t`Brand Kit`}</FormLabel>
              <Link
                href={orgSettingsUrl(organizationSlug, "brand-kits")}
                className="text-primary hover:text-primary/80 text-xs underline"
              >
                {t`Manage`}
              </Link>
            </div>
            <BrandKitSelect
              value={field.value}
              onChange={field.onChange}
              brandKits={brandKits}
              disabled={isBusy}
            />
            <FormMessage />
            <p className="text-muted-foreground text-xs">
              {t`Branding on the auth and share pages for this link.`}
            </p>
          </FormItem>
        )}
      />

      <FormField
        control={control}
        name="tagIds"
        render={({ field }) => {
          const currentTags = field.value || [];
          return (
            <FormItem className="w-full">
              <div className="flex items-center justify-between">
                <FormLabel>{t`Tags`}</FormLabel>
                <Link
                  href={orgSettingsUrl(organizationSlug, "tags")}
                  className="text-primary hover:text-primary/80 text-xs underline"
                >
                  {t`Manage`}
                </Link>
              </div>
              <FormControl>
                <TagMultiSelect
                  options={tagOptions}
                  value={currentTags}
                  onValueChange={field.onChange}
                  placeholder={t`Select tags (optional)`}
                  disabled={isBusy}
                  searchPlaceholder={t`Search or add tags...`}
                  onCreateTag={onCreateTag}
                  noTagsFoundLabel={t`No tags found.`}
                  noTagsYetLabel={t`No tags yet.`}
                  noTagsYetHint={t`Type a name above or choose Create tag.`}
                  createTagLabel={t`Create tag`}
                  creatingLabel={t`Creating`}
                  createTagWithNameLabel={(name) => t`Create "${name}"`}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          );
        }}
      />
    </>
  );
}
