"use client";

import { useRef } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import type { Control, FieldValues, Path } from "react-hook-form";

import { Button } from "@hvelv/ui/components/button";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { InfoIcon } from "@hvelv/ui/components/infoIcon";

interface WatermarkImageValues {
  dataUrl?: string | undefined;
  url?: string | undefined;
  width: number;
  height: number;
  scale: number;
}

interface WatermarkImagePickerProps<TFieldValues extends FieldValues> {
  control: Control<TFieldValues>;
  name: Path<TFieldValues>;
  disabled?: boolean | undefined;
}

export function WatermarkImagePicker<TFieldValues extends FieldValues>({
  control,
  name,
  disabled,
}: WatermarkImagePickerProps<TFieldValues>) {
  const { t } = useLingui();
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => {
        const image = field.value as WatermarkImageValues | undefined;

        const handleFile = (file: File) => {
          const reader = new FileReader();
          reader.onload = () => {
            const dataUrl =
              typeof reader.result === "string" ? reader.result : "";
            const img = new Image();
            img.onload = () => {
              field.onChange({
                dataUrl,
                url: undefined,
                width: img.naturalWidth,
                height: img.naturalHeight,
                scale: image?.scale ?? 0.2,
              });
            };
            img.src = dataUrl;
          };
          reader.readAsDataURL(file);
        };

        return (
          <FormItem>
            <FormControl>
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center gap-1.5">
                  <FormLabel className="mb-0!">{t`Logo Image`}</FormLabel>
                  <InfoIcon
                    content={t`Upload a logo to use as the watermark, with or without text. Supports PNG, JPEG, WebP, and GIF (recommended: PNG with transparency).`}
                    size={14}
                  />
                </div>

                {image ? (
                  <div className="flex items-center gap-3">
                    <div className="border-border bg-muted flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md border">
                      {/* eslint-disable-next-line @next/next/no-img-element -- data-URL/hosted preview */}
                      <img
                        src={image.dataUrl ?? image.url}
                        alt={t`Watermark logo preview`}
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <button
                        type="button"
                        className="text-muted-foreground cursor-pointer text-xs underline"
                        onClick={() => inputRef.current?.click()}
                        disabled={disabled}
                      >
                        <Trans>Replace</Trans>
                      </button>
                      <button
                        type="button"
                        className="text-destructive cursor-pointer text-xs underline"
                        onClick={() => field.onChange(undefined)}
                        disabled={disabled}
                      >
                        <Trans>Remove</Trans>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      text={t`Upload logo`}
                      disabled={disabled}
                      onClick={() => inputRef.current?.click()}
                    />
                  </div>
                )}

                <input
                  ref={inputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  disabled={disabled}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFile(file);
                    e.target.value = "";
                  }}
                />

                {image && (
                  <div className="flex items-center gap-3">
                    <FormLabel className="mb-0! w-12 text-xs font-normal">
                      <Trans>Size</Trans>
                    </FormLabel>
                    <input
                      aria-label={t`Watermark size`}
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={image.scale}
                      onChange={(e) =>
                        field.onChange({
                          ...image,
                          scale: Number(e.target.value),
                        })
                      }
                      className="w-[160px]"
                    />
                    <span className="text-muted-foreground text-xs tabular-nums">
                      {Math.round(image.scale * 100)}%
                    </span>
                  </div>
                )}

                {image && (
                  <p className="text-muted-foreground text-xs leading-relaxed">
                    <Trans>
                      The logo is sized relative to the page. Tiling, position,
                      rotation, and opacity apply to the logo exactly like the
                      text.
                    </Trans>
                  </p>
                )}
              </div>
            </FormControl>
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}
