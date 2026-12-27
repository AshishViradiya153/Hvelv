"use client";

import { memo, useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { Trans, useLingui } from "@lingui/react/macro";
import {
  useFormContext,
  useFormState,
  useWatch,
  type FieldError,
} from "react-hook-form";

import { translateOptions } from "@hvelv/shared/lib/i18n/msgTr";
import { Button } from "@hvelv/ui/components/button";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { Plus, Settings, Trash2 } from "@hvelv/ui/components/icons";
import { InfoIcon } from "@hvelv/ui/components/infoIcon";
import { Sheet, SheetTrigger } from "@hvelv/ui/components/sheet";
import { Switch } from "@hvelv/ui/components/switch";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import { FormGroup } from "@/components/common/forms/FormGroup";
import { ToggleField } from "@/components/common/forms/ToggleField";
import { featureToggle, type FeatureLock } from "@/features/billing";
import type { LinkSettingsValues } from "@/features/links/components/schemas/linkSettingsSchema";
import type { WatermarkPreset } from "@/features/viewer";
import { orgSettingsUrl } from "@/lib/utils/routes/settingsRoutes";

import { CustomFieldsSidebar } from "../content/CustomFieldsSidebar";
import {
  WATERMARK_MANUAL_OPTION,
  WATERMARK_POSITION_OPTIONS,
} from "../form/linkPresetFormOptions";
import { WatermarkSettingsSidebar } from "./WatermarkSettingsSidebar";
import { WatermarkTextField } from "./WatermarkTextField";

const EMPTY_WATERMARK_CONFIGS: WatermarkPreset[] = [];

interface WatermarkGroupProps {
  watermarkConfigs?: WatermarkPreset[] | undefined;
  organizationSlug?: string | undefined;
  hideTitle?: boolean | undefined;
  collapsible?: boolean | undefined;
  disableCustomFields?: boolean | undefined;
  documentType?: string | null | undefined;
  lock?: FeatureLock | undefined;
}

/** Watermark + custom-field settings; reads the surrounding link form. */
export const WatermarkGroup = memo(function WatermarkGroup({
  watermarkConfigs = EMPTY_WATERMARK_CONFIGS,
  organizationSlug,
  hideTitle = false,
  collapsible = true,
  disableCustomFields = false,
  documentType,
  lock,
}: WatermarkGroupProps) {
  const { t } = useLingui();
  const watermark = featureToggle(lock);
  const positionOptions = useMemo(
    () => translateOptions(WATERMARK_POSITION_OPTIONS, t),
    [t],
  );
  const [isWatermarkOpen, setWatermarkOpen] = useState(false);
  const [isCustomFieldsOpen, setCustomFieldsOpen] = useState(false);

  const { control, setValue } = useFormContext<LinkSettingsValues>();
  const [
    enableWatermark,
    watermarkConfigId,
    watermarkPosition,
    watermarkRotation,
    watermarkFontSize,
    watermarkOpacity,
    watermarkColor,
    enableCustomFields,
    customFields,
  ] = useWatch({
    control,
    name: [
      "enableWatermark",
      "watermarkConfigId",
      "watermarkPosition",
      "watermarkRotation",
      "watermarkFontSize",
      "watermarkOpacity",
      "watermarkColor",
      "enableCustomFields",
      "customFields",
    ],
  });

  const displayPosition = watermarkPosition || "center";
  const displayRotation = watermarkRotation ?? 45;
  const displayFontSize = watermarkFontSize ?? 12;
  const displayOpacity = watermarkOpacity ?? 0.5;
  const displayColor = watermarkColor || "#000000";

  const getPositionLabel = useCallback(
    (position: string) => {
      return (
        positionOptions.find((opt) => opt.value === position)?.label || position
      );
    },
    [positionOptions],
  );

  const { errors } = useFormState({ control, name: "customFields" });
  // An array field's own error (max count) sits on the array or its root.
  const customFieldsError = errors.customFields as
    (FieldError & { root?: FieldError | undefined }) | undefined;
  const customFieldsMessage =
    customFieldsError?.message ?? customFieldsError?.root?.message;

  const handleRemoveCustomField = useCallback(
    (index: number) => {
      if (!customFields) return;
      setValue(
        "customFields",
        customFields.filter((_, i) => i !== index),
      );
    },
    [customFields, setValue],
  );

  const handleWatermarkConfigChange = useCallback(
    (value: string, configField: { onChange: (value: string) => void }) => {
      if (value === "manual") {
        configField.onChange("");
        return;
      }
      configField.onChange(value);
      const selectedConfig = watermarkConfigs.find(
        (watermarkConfig) => watermarkConfig.id === value,
      );
      if (selectedConfig) {
        setValue("watermarkText", selectedConfig.text);
        setValue("watermarkIsTiled", selectedConfig.isTiled);
        setValue("watermarkPosition", selectedConfig.position);
        setValue("watermarkRotation", selectedConfig.rotation);
        setValue("watermarkColor", selectedConfig.color);
        setValue("watermarkFontSize", selectedConfig.fontSize);
        setValue("watermarkOpacity", selectedConfig.opacity);
      }
    },
    [watermarkConfigs, setValue],
  );

  return (
    <FormGroup
      title={t`Watermarking and Custom Fields`}
      description={t`Add a watermark to protect your content and collect custom information from viewers`}
      hideTitle={hideTitle}
      collapsible={collapsible}
    >
      <ToggleField
        control={control}
        name="enableWatermark"
        label={t`Enable Watermark`}
        tooltip={t`Add a watermark overlay to protect your content from unauthorized use`}
        disabled={watermark.disabled}
        thumbIcon={watermark.thumbIcon}
        onCheckedChange={watermark.onCheckedChange}
      />

      {enableWatermark && (
        <>
          {watermarkConfigs.length > 0 && (
            <FormField
              control={control}
              name="watermarkConfigId"
              render={({ field: configField }) => {
                return (
                  <FormItem>
                    <div className="flex items-center justify-between">
                      <FormLabel>
                        <div className="flex items-center gap-2">
                          <span>
                            <Trans>Select Watermark Config</Trans>
                          </span>
                          <InfoIcon
                            content={t`Choose a saved watermark configuration or add manually`}
                            size={14}
                          />
                        </div>
                      </FormLabel>
                      {organizationSlug && (
                        <Link
                          href={orgSettingsUrl(organizationSlug, "watermark")}
                          className="text-primary hover:text-primary/80 text-xs underline"
                        >
                          <Trans>Manage</Trans>
                        </Link>
                      )}
                    </div>
                    <FormControl>
                      <DropdownSelect
                        value={configField.value || "manual"}
                        placeholder={t`Select a saved config`}
                        options={[
                          ...watermarkConfigs.map((config) => ({
                            value: config.id,
                            label: config.name,
                            keywords: [config.name, config.id],
                          })),
                          {
                            value: "manual",
                            label: t(WATERMARK_MANUAL_OPTION),
                          },
                        ]}
                        onValueChange={(value) => {
                          if (!value) return;
                          handleWatermarkConfigChange(value, configField);
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                );
              }}
            />
          )}

          {(() => {
            const shouldShowManualFields =
              watermarkConfigs.length === 0 ||
              !watermarkConfigId ||
              watermarkConfigId === "";

            if (!shouldShowManualFields) {
              return null;
            }

            return (
              <>
                <FormField
                  control={control}
                  name="watermarkText"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center gap-1.5">
                        <FormLabel>
                          <Trans>Watermark Text</Trans>
                        </FormLabel>
                        <InfoIcon
                          content={t`The text to display as the watermark (required when watermark is enabled)`}
                        />
                      </div>
                      <WatermarkTextField
                        ref={field.ref}
                        name={field.name}
                        onBlur={field.onBlur}
                        value={field.value || ""}
                        onChange={field.onChange}
                        placeholder={t`e.g., Confidential, Draft, Company Name`}
                      />
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="bg-muted flex flex-wrap items-center gap-x-3 gap-y-0.5 rounded-lg border p-2">
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground text-sm">
                      <Trans>Position:</Trans>
                    </span>
                    <span className="text-foreground text-sm font-medium">
                      {getPositionLabel(displayPosition)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground text-sm">
                      <Trans>Rotation:</Trans>
                    </span>
                    <span className="text-foreground text-sm font-medium">
                      {displayRotation}°
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground text-sm">
                      {t`Font Size:`}
                    </span>
                    <span className="text-foreground text-sm font-medium">
                      {displayFontSize}px
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground text-sm">
                      <Trans>Opacity:</Trans>
                    </span>
                    <span className="text-foreground text-sm font-medium">
                      {displayOpacity}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground text-sm">
                      <Trans>Tiled / Mosaic:</Trans>
                    </span>
                    <FormField
                      control={control}
                      name="watermarkIsTiled"
                      render={({ field }) => (
                        <FormControl>
                          <Switch
                            checked={field.value ?? false}
                            onCheckedChange={field.onChange}
                          />
                        </FormControl>
                      )}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground text-sm">
                      <Trans>Color:</Trans>
                    </span>
                    <div className="flex items-center gap-2">
                      <div
                        className="h-4 w-4 rounded border"
                        style={{ background: displayColor }}
                      />
                      <span className="text-foreground text-sm font-medium">
                        {displayColor}
                      </span>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="hover:bg-muted ml-auto"
                    tooltip={t`Configure watermark`}
                    onClick={() => setWatermarkOpen(true)}
                    icon={
                      <Settings className="text-muted-foreground h-4 w-4" />
                    }
                  />
                  <WatermarkSettingsSidebar
                    control={control}
                    isOpen={isWatermarkOpen}
                    onClose={() => setWatermarkOpen(false)}
                    defaultPosition={displayPosition}
                    defaultRotation={displayRotation}
                    defaultFontSize={displayFontSize}
                    defaultOpacity={displayOpacity}
                    defaultColor={displayColor}
                    documentType={documentType}
                  />
                </div>
              </>
            );
          })()}
        </>
      )}

      {!disableCustomFields && (
        <div className="space-y-4">
          <ToggleField
            control={control}
            name="enableCustomFields"
            label={t`Enable Custom Fields`}
            tooltip={t`Collect custom information from viewers before they can access the content`}
          />

          {enableCustomFields && (
            <>
              <div className="bg-muted space-y-3 rounded-lg border p-2">
                {customFields && customFields.length > 0 ? (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-foreground text-sm font-medium">
                        {(() => {
                          const customFieldsCount = customFields.length;
                          return t`Custom Fields (${customFieldsCount}/3)`;
                        })()}
                      </span>
                      <Sheet
                        open={isCustomFieldsOpen}
                        onOpenChange={setCustomFieldsOpen}
                      >
                        <SheetTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            className="hover:bg-muted"
                            tooltip={t`Configure custom fields`}
                            icon={
                              <Settings className="text-muted-foreground h-4 w-4" />
                            }
                          />
                        </SheetTrigger>
                        <CustomFieldsSidebar
                          isOpen={isCustomFieldsOpen}
                          onClose={() => setCustomFieldsOpen(false)}
                        />
                      </Sheet>
                    </div>
                    <div className="space-y-2">
                      {customFields.map((field, index) => {
                        const stableKey =
                          field.identifier ||
                          field.label ||
                          field.type ||
                          "field";
                        const fieldNumber = index + 1;
                        return (
                          <div
                            key={stableKey}
                            className="bg-background flex items-center justify-between rounded border p-2"
                          >
                            <div className="flex items-center gap-2">
                              <span className="text-foreground text-sm">
                                {field.label || t`Field ${fieldNumber}`}
                              </span>
                              <span className="text-muted-foreground text-xs">
                                ({field.type.replace("_", " ").toLowerCase()})
                              </span>
                              {field.required && (
                                <span className="text-destructive text-xs">
                                  *
                                </span>
                              )}
                            </div>
                            <Button
                              type="button"
                              variant="ghost-destructive-subtle"
                              size="icon"
                              onClick={() => handleRemoveCustomField(index)}
                              className="h-8 w-8"
                              tooltip={t`Remove field`}
                              icon={<Trash2 className="h-4 w-4" />}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-sm">
                      {t`No custom fields added yet`}
                    </span>
                    <Sheet
                      open={isCustomFieldsOpen}
                      onOpenChange={setCustomFieldsOpen}
                    >
                      <SheetTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          icon={<Plus className="h-4 w-4" />}
                          tooltip={t`Create Custom Fields`}
                          aria-label={t`Create Custom Fields`}
                        />
                      </SheetTrigger>
                      <CustomFieldsSidebar
                        isOpen={isCustomFieldsOpen}
                        onClose={() => setCustomFieldsOpen(false)}
                      />
                    </Sheet>
                  </div>
                )}
              </div>
              {customFieldsMessage && (
                <p className="text-destructive text-sm">
                  {customFieldsMessage}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </FormGroup>
  );
});
