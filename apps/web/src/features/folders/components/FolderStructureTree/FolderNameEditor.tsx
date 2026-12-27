"use client";

import { useEffect, useRef } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Check, X } from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";

interface FolderNameEditorProps {
  value: string;
  onValueChange: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
  nameError: string | null;
}

export function FolderNameEditor({
  value,
  onValueChange,
  onSave,
  onCancel,
  nameError,
}: FolderNameEditorProps) {
  const { t } = useLingui();
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      const container = containerRef.current;
      if (!container || !container.contains(document.activeElement)) return;
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    };
    window.addEventListener("keydown", handleEscape, true);
    return () => window.removeEventListener("keydown", handleEscape, true);
  }, [onCancel]);

  return (
    <div ref={containerRef} className="flex-1 space-y-1">
      <div className="flex items-center gap-1">
        <Input
          value={value}
          onChange={(e) => {
            onValueChange(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Enter" && !nameError && value.trim()) {
              onSave();
            }
          }}
          className={
            nameError ? "border-destructive h-7 text-sm" : "h-7 text-sm"
          }
          autoFocus
        />
        <Button
          size="sm"
          variant="ghost"
          tooltip={t`Save name`}
          onClick={onSave}
          disabled={!!nameError || !value.trim()}
          icon={<Check className="h-3 w-3" />}
        />
        <Button
          size="sm"
          variant="ghost"
          tooltip={t`Cancel rename`}
          onClick={onCancel}
          icon={<X className="h-3 w-3" />}
        />
      </div>
      {nameError && (
        <p className="text-destructive px-1 text-xs">{nameError}</p>
      )}
    </div>
  );
}
