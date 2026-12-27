"use client";

import { useMemo } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import {
  useWatch,
  type Control,
  type FieldValues,
  type Path,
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
import { InfoIcon } from "@hvelv/ui/components/infoIcon";
import { Input } from "@hvelv/ui/components/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@hvelv/ui/components/inputGroup";
import {
  ResizableSheetContent,
  Sheet,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@hvelv/ui/components/sheet";
import { cn } from "@hvelv/ui/lib/utils";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import { ToggleField } from "@/components/common/forms/ToggleField";
import { SheetBody, SheetFooterSplit } from "@/components/common/SheetLayout";

import {
  WATERMARK_APPLY_ON_OPTIONS,
  WATERMARK_FONT_OPTIONS,
  WATERMARK_POSITION_OPTIONS,
  WATERMARK_TILED_OPTION,
} from "../form/linkPresetFormOptions";
import { WatermarkImagePicker } from "./WatermarkImagePicker";
import { WatermarkTextField } from "./WatermarkTextField";

interface WatermarkSettingsProps<TFieldValues extends FieldValues> {
  control: Control<TFieldValues>;
  isOpen: boolean;
  onClose: () => void;
  defaultPosition?: string | undefined;
  defaultRotation?: number | undefined;
  defaultFontSize?: number | undefined;
  defaultOpacity?: number | undefined;
  defaultColor?: string | undefined;
  defaultFontFamily?: string | undefined;
  defaultApplyOn?: "both" | "view" | "download" | undefined;
  mode?: "create" | "edit" | undefined;
  onSubmit?: (() => void) | undefined;
  isPending?: boolean | undefined;
  fieldPrefix?: string | undefined;
  showNameAndText?: boolean | undefined;
  documentType?: string | null | undefined;
}

const ROTATION_OPTIONS = [
  { value: 0, label: "0°" },
  { value: 15, label: "15°" },
  { value: 30, label: "30°" },
  { value: 45, label: "45°" },
  { value: 60, label: "60°" },
  { value: 90, label: "90°" },
  { value: 135, label: "135°" },
  { value: 180, label: "180°" },
];

const OPACITY_OPTIONS = [
  { value: 0.1, label: "10%" },
  { value: 0.2, label: "20%" },
  { value: 0.3, label: "30%" },
  { value: 0.4, label: "40%" },
  { value: 0.5, label: "50%" },
  { value: 0.6, label: "60%" },
  { value: 0.7, label: "70%" },
  { value: 0.8, label: "80%" },
  { value: 0.9, label: "90%" },
  { value: 1.0, label: "100%" },
];

export function WatermarkSettingsSidebar<TFieldValues extends FieldValues>({
  control,
  isOpen,
  onClose,
  defaultPosition = "center",
  defaultRotation = 45,
  defaultFontSize = 12,
  defaultOpacity = 0.5,
  defaultColor = "#000000",
  defaultFontFamily = "helvetica",
  defaultApplyOn = "both",
  mode = "edit",
  onSubmit,
  isPending = false,
  fieldPrefix = "watermark",
  showNameAndText = false,
  documentType: _documentType,
}: WatermarkSettingsProps<TFieldValues>) {
  const { t } = useLingui();
  const positionOptions = useMemo(
    () => translateOptions(WATERMARK_POSITION_OPTIONS, t),
    [t],
  );
  const fontOptions = useMemo(
    () => translateOptions(WATERMARK_FONT_OPTIONS, t),
    [t],
  );
  const applyOnOptions = useMemo(
    () => translateOptions(WATERMARK_APPLY_ON_OPTIONS, t),
    [t],
  );
  const isCreateMode = mode === "create";

  const getFieldName = (field: string): Path<TFieldValues> => {
    if (!fieldPrefix) {
      return field as Path<TFieldValues>;
    }
    return `${fieldPrefix}${field.charAt(0).toUpperCase() + field.slice(1)}` as Path<TFieldValues>;
  };

  const isTiled = useWatch({
    control,
    name: getFieldName("isTiled"),
  }) as boolean | undefined;

  return (
    <Sheet open={isOpen} onOpenChange={onClose}>
      <ResizableSheetContent
        side="right"
        storageKey="watermark-settings-sheet-width"
        defaultWidth={576}
        minWidth={420}
        className="flex w-full flex-col gap-0"
      >
        <SheetHeader>
          <SheetTitle>
            {isCreateMode
              ? t`Create Watermark Configuration`
              : t`Watermark Settings`}
          </SheetTitle>
          <SheetDescription>
            {isCreateMode
              ? t`Create a reusable watermark configuration that can be applied to your links and data rooms.`
              : t`Configure watermark appearance and position settings`}
          </SheetDescription>
        </SheetHeader>
        <SheetBody>
          {showNameAndText && (
            <>
              <FormField
                control={control}
                name={"name" as Path<TFieldValues>}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t`Name`}</FormLabel>
                    <FormControl>
                      <Input
                        placeholder={t`Enter configuration name`}
                        autoComplete="off"
                        disabled={isPending}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={control}
                name={"text" as Path<TFieldValues>}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      <Trans>Watermark Text</Trans>
                    </FormLabel>
                    <WatermarkTextField
                      ref={field.ref}
                      name={field.name}
                      onBlur={field.onBlur}
                      value={field.value || ""}
                      onChange={field.onChange}
                      placeholder={"e.g., Confidential, Draft, {{email}}"}
                      autoComplete="off"
                      disabled={isPending}
                    />
                    <FormMessage />
                  </FormItem>
                )}
              />
            </>
          )}
          <WatermarkImagePicker
            control={control}
            name={getFieldName("image")}
            disabled={isPending}
          />
          <ToggleField<TFieldValues>
            control={control}
            name={getFieldName("isTiled")}
            label={t`Tiled / Mosaic`}
            tooltip={t`Repeat the watermark across the entire document`}
          />

          <FormField
            control={control}
            name={getFieldName("position")}
            render={({ field }) => {
              const selectedPosition = field.value || defaultPosition;
              const tiledMode = isTiled ?? false;

              const gridPositions = [
                "top-left",
                "top-center",
                "top-right",
                "center-left",
                "center",
                "center-right",
                "bottom-left",
                "bottom-center",
                "bottom-right",
              ];

              const displayValue = tiledMode ? "tiled" : selectedPosition;

              return (
                <FormItem>
                  <div className="space-y-3">
                    <div className="flex items-center gap-1.5">
                      <FormLabel>
                        <Trans>Position</Trans>
                      </FormLabel>
                      <InfoIcon
                        content={t`Where to place the watermark on the document`}
                        size={14}
                      />
                    </div>
                    <div className="flex flex-col items-center gap-2">
                      <div className="grid w-fit grid-cols-3 gap-1.5 p-1">
                        {gridPositions.map((position) => {
                          const isSelected =
                            !tiledMode && position === selectedPosition;
                          const isFilled = tiledMode || isSelected;

                          return (
                            <button
                              key={position}
                              type="button"
                              onClick={() => {
                                if (!tiledMode) {
                                  field.onChange(position);
                                }
                              }}
                              disabled={tiledMode}
                              className={cn(
                                "h-7 w-7 rounded-sm border transition-all",
                                isFilled
                                  ? "bg-foreground border-foreground"
                                  : "border-border hover:border-foreground-lighter hover:bg-muted bg-transparent",
                                !tiledMode && "cursor-pointer active:scale-95",
                                tiledMode && "cursor-default opacity-60",
                              )}
                              aria-label={
                                positionOptions.find(
                                  (opt) => opt.value === position,
                                )?.label
                              }
                            />
                          );
                        })}
                      </div>
                      {tiledMode && (
                        <p className="text-muted-foreground text-center text-xs">
                          <Trans>
                            All positions selected (Tiled / Mosaic mode)
                          </Trans>
                        </p>
                      )}
                    </div>
                    <FormControl>
                      <DropdownSelect
                        value={displayValue}
                        placeholder={t`Select position`}
                        disabled={tiledMode}
                        options={[
                          {
                            value: "tiled",
                            label: t(WATERMARK_TILED_OPTION),
                            disabled: !tiledMode,
                          },
                          ...positionOptions.map((option) => ({
                            value: option.value,
                            label: option.label,
                            disabled: tiledMode,
                          })),
                        ]}
                        onValueChange={(value) => {
                          if (!value) return;
                          if (!tiledMode && value !== "tiled") {
                            field.onChange(value);
                          }
                        }}
                      />
                    </FormControl>
                  </div>
                  <FormMessage />
                </FormItem>
              );
            }}
          />

          <FormField
            control={control}
            name={getFieldName("rotation")}
            render={({ field }) => (
              <FormItem>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <FormLabel className="mb-0!">{t`Rotation`}</FormLabel>
                    <InfoIcon
                      content={t`Rotation angle in degrees`}
                      size={14}
                    />
                  </div>
                  <FormControl>
                    <DropdownSelect
                      value={String(field.value ?? defaultRotation)}
                      placeholder={t`Select rotation`}
                      triggerClassName="w-[180px]"
                      options={ROTATION_OPTIONS.map((option) => ({
                        value: String(option.value),
                        label: option.label,
                      }))}
                      onValueChange={(value) => {
                        if (!value) return;
                        field.onChange(Number(value));
                      }}
                    />
                  </FormControl>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={control}
            name={getFieldName("color")}
            render={({ field }) => (
              <FormItem>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <FormLabel className="mb-0!">{t`Color`}</FormLabel>
                    <InfoIcon
                      content={t`Watermark text color in hex format (e.g., #000000)`}
                      size={14}
                    />
                  </div>
                  <FormControl>
                    <InputGroup className="w-[180px]">
                      <InputGroupAddon>
                        <InputGroupText>#</InputGroupText>
                      </InputGroupAddon>
                      <InputGroupInput
                        type="text"
                        value={
                          (field.value || defaultColor).replace("#", "") || ""
                        }
                        onChange={(e) => {
                          const value = e.target.value.trim();
                          if (
                            value === "" ||
                            /^[0-9A-Fa-f]{0,6}$/.test(value)
                          ) {
                            const hexValue = value ? `#${value}` : defaultColor;
                            field.onChange(hexValue);
                          }
                        }}
                        placeholder={defaultColor.replace("#", "")}
                        className="font-mono"
                        maxLength={6}
                      />
                      <InputGroupAddon align="inline-end" className="p-0">
                        <input
                          aria-label={t`Watermark color`}
                          type="color"
                          value={field.value || defaultColor}
                          onChange={(e) => field.onChange(e.target.value)}
                          className="h-9 w-16 cursor-pointer border-0 bg-transparent"
                        />
                      </InputGroupAddon>
                    </InputGroup>
                  </FormControl>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={control}
            name={getFieldName("fontFamily")}
            render={({ field }) => (
              <FormItem>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <FormLabel className="mb-0!">{t`Font`}</FormLabel>
                    <InfoIcon
                      content={t`Font used for the watermark text. Helvetica uses the PDF's built-in font; Liberation Sans variants are embedded and are metrically compatible with Helvetica.`}
                      size={14}
                    />
                  </div>
                  <FormControl>
                    <DropdownSelect
                      value={field.value || defaultFontFamily}
                      placeholder={t`Select font`}
                      triggerClassName="w-[180px]"
                      options={fontOptions.map((option) => ({
                        value: option.value,
                        label: option.label,
                      }))}
                      onValueChange={(value) => {
                        if (!value) return;
                        field.onChange(value);
                      }}
                    />
                  </FormControl>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={control}
            name={getFieldName("fontSize")}
            render={({ field }) => (
              <FormItem>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <FormLabel className="mb-0!">{t`Font Size`}</FormLabel>
                    <InfoIcon content={t`Font size in pixels`} size={14} />
                  </div>
                  <FormControl>
                    <Input
                      type="number"
                      value={field.value ?? defaultFontSize}
                      onChange={(e) =>
                        field.onChange(
                          e.target.value
                            ? Number(e.target.value)
                            : defaultFontSize,
                        )
                      }
                      min={8}
                      max={72}
                      className="w-[180px]"
                    />
                  </FormControl>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={control}
            name={getFieldName("opacity")}
            render={({ field }) => (
              <FormItem>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <FormLabel className="mb-0!">{t`Opacity`}</FormLabel>
                    <InfoIcon
                      content={t`Opacity level from 0 (transparent) to 1 (opaque)`}
                      size={14}
                    />
                  </div>
                  <FormControl>
                    <DropdownSelect
                      value={String(field.value ?? defaultOpacity)}
                      placeholder={t`Select opacity`}
                      triggerClassName="w-[180px]"
                      options={OPACITY_OPTIONS.map((option) => ({
                        value: String(option.value),
                        label: option.label,
                      }))}
                      onValueChange={(value) => {
                        if (!value) return;
                        field.onChange(Number(value));
                      }}
                    />
                  </FormControl>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={control}
            name={getFieldName("applyOn")}
            render={({ field }) => (
              <FormItem>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <FormLabel className="mb-0!">{t`Apply On`}</FormLabel>
                    <InfoIcon
                      content={t`Choose where the watermark is applied. "Viewing & Download" watermarks both the browser preview and downloaded files.`}
                      size={14}
                    />
                  </div>
                  <FormControl>
                    <DropdownSelect
                      value={field.value || defaultApplyOn}
                      placeholder={t`Select where to apply`}
                      triggerClassName="w-[180px]"
                      options={applyOnOptions.map((option) => ({
                        value: option.value,
                        label: option.label,
                      }))}
                      onValueChange={(value) => {
                        if (!value) return;
                        field.onChange(value);
                      }}
                    />
                  </FormControl>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />
        </SheetBody>
        <SheetFooter>
          <SheetFooterSplit
            start={
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                text={t`Cancel`}
              />
            }
            end={
              isCreateMode ? (
                <Button
                  type="button"
                  onClick={onSubmit}
                  disabled={isPending}
                  loading={isPending}
                  text={isPending ? t`Creating` : t`Create Watermark`}
                />
              ) : (
                <Button
                  type="button"
                  onClick={onSubmit || onClose}
                  disabled={isPending}
                  loading={isPending}
                  text={isPending ? t`Saving` : t`Save`}
                />
              )
            }
          />
        </SheetFooter>
      </ResizableSheetContent>
    </Sheet>
  );
}
