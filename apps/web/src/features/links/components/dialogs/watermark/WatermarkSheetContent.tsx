/* @license Enterprise */

"use client";

import { useWatch, type UseFormReturn } from "react-hook-form";

import { WatermarkSettingsSidebar } from "@/features/links/components/presets/watermarks/WatermarkSettingsSidebar";
import type { WatermarkPreset } from "@/features/viewer";
import type { WatermarkValues } from "@/lib/utils/watermark/watermarkConfigSchemas";

interface WatermarkSheetContentProps {
  form: UseFormReturn<WatermarkValues>;
  isSheetOpen: boolean;
  onClose: () => void;
  onSubmit: () => void;
  isPending: boolean;
  mode: "create" | "edit";
  selectedConfig?: WatermarkPreset | null | undefined;
}

export function WatermarkSheetContent({
  form,
  isSheetOpen,
  onClose,
  onSubmit,
  isPending,
  mode,
  selectedConfig,
}: WatermarkSheetContentProps) {
  const position = useWatch({ control: form.control, name: "position" });
  const rotation = useWatch({ control: form.control, name: "rotation" });
  const fontSize = useWatch({ control: form.control, name: "fontSize" });
  const opacity = useWatch({ control: form.control, name: "opacity" });
  const color = useWatch({ control: form.control, name: "color" });

  const defaultPosition = position;
  const defaultRotation = rotation;
  const defaultFontSize = fontSize;
  const defaultOpacity = opacity;
  const defaultColor = color || selectedConfig?.color || "#000000";

  if (mode === "edit" && !selectedConfig) {
    return null;
  }

  return (
    <WatermarkSettingsSidebar<WatermarkValues>
      control={form.control}
      isOpen={isSheetOpen}
      onClose={onClose}
      mode={mode}
      onSubmit={onSubmit}
      isPending={isPending}
      defaultPosition={defaultPosition}
      defaultRotation={defaultRotation}
      defaultFontSize={defaultFontSize}
      defaultOpacity={defaultOpacity}
      defaultColor={defaultColor}
      fieldPrefix=""
      showNameAndText={true}
    />
  );
}
