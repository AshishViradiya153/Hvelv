"use client";

import { useCallback, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Check, Pencil, X } from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@hvelv/ui/components/popover";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import { TagColorDot } from "@hvelv/ui/components/tagColorDot";
import { cn } from "@hvelv/ui/lib/utils";

import {
  TAG_NAME_MAX_LENGTH,
  tagNameProblem,
  type ImportedTag,
} from "@/features/tags/shared/import/tagImport";
import { tagNameKey } from "@/features/tags/shared/nameKey";

import { TagColorPicker } from "../TagColorPicker";

interface TagImportRowProps {
  tag: ImportedTag;
  index: number;
  isNew: boolean;
  disabled: boolean;
  hasImportError: boolean;
  nameCounts: Map<string, number>;
  onUpdate: (index: number, patch: Partial<ImportedTag>) => void;
  onRemove: (index: number) => void;
}

function TagColorPopover({
  color,
  disabled,
  onChange,
}: {
  color: string | null;
  disabled: boolean;
  onChange: (color: string | null) => void;
}) {
  const { t } = useLingui();
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={t`Change color`}
          title={t`Change color`}
          className="hover:bg-muted flex h-5 w-5 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
        >
          <TagColorDot color={color} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-2">
        <TagColorPicker
          compact
          value={color}
          disabled={disabled}
          onValueChange={(value) => {
            onChange(value);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

export function TagImportRow({
  tag,
  index,
  isNew,
  disabled,
  hasImportError,
  nameCounts,
  onUpdate,
  onRemove,
}: TagImportRowProps) {
  const { t } = useLingui();
  const [isEditing, setIsEditing] = useState(isNew);
  const [draftName, setDraftName] = useState(tag.name);
  const [nameError, setNameError] = useState<string | null>(null);
  const tagName = tag.name;
  // Submitting makes the row read-only; the draft survives so a retry keeps the text.
  const editing = isEditing && !disabled;

  const validateDraft = useCallback(
    (value: string): string | null => {
      const problem = tagNameProblem(value, (key) => {
        const count = nameCounts.get(key) ?? 0;
        const allowed = tagNameKey(tagName) === key ? 1 : 0;
        return count > allowed;
      });
      if (!problem) return null;
      switch (problem.kind) {
        case "empty":
          return t`Tag name cannot be empty`;
        case "too_long":
          return t`Tag name is too long`;
        case "duplicate":
          return t`A tag with this name already exists`;
      }
    },
    [nameCounts, tagName, t],
  );

  const handleDraftChange = (value: string) => {
    setDraftName(value);
    setNameError(validateDraft(value));
  };

  const handleSave = useCallback(() => {
    const error = validateDraft(draftName);
    if (error) {
      setNameError(error);
      return;
    }
    onUpdate(index, { name: draftName.trim() });
    setNameError(null);
    setIsEditing(false);
  }, [draftName, index, onUpdate, validateDraft]);

  const handleCancel = useCallback(() => {
    if (isNew) {
      onRemove(index);
      return;
    }
    setDraftName(tagName);
    setNameError(null);
    setIsEditing(false);
  }, [index, isNew, onRemove, tagName]);

  const colorControl = (
    <TagColorPopover
      color={tag.color}
      disabled={disabled}
      onChange={(color) => onUpdate(index, { color })}
    />
  );

  if (editing) {
    return (
      <div className="space-y-1 rounded-md px-2 py-1.5">
        <div className="flex items-center gap-1">
          {colorControl}
          <Input
            value={draftName}
            maxLength={TAG_NAME_MAX_LENGTH}
            autoFocus
            aria-invalid={Boolean(nameError)}
            placeholder={t`Tag name`}
            className={cn("h-7 text-sm", nameError && "border-destructive")}
            onChange={(event) => handleDraftChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === "Enter" && !nameError && draftName.trim()) {
                handleSave();
              }
              if (event.key === "Escape") handleCancel();
            }}
          />
          <Button
            type="button"
            size="sm"
            variant="ghost"
            tooltip={t`Save name`}
            disabled={Boolean(nameError) || !draftName.trim()}
            icon={<Check className="h-3 w-3" />}
            onClick={handleSave}
          />
          <Button
            type="button"
            size="sm"
            variant="ghost"
            tooltip={t`Cancel rename`}
            icon={<X className="h-3 w-3" />}
            onClick={handleCancel}
          />
        </div>
        {nameError ? (
          <p className="text-destructive px-1 text-xs">{nameError}</p>
        ) : null}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "hover:bg-muted/50 flex items-center justify-between gap-2 rounded-md px-2 py-1.5",
        hasImportError && "bg-destructive/5",
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        {colorControl}
        <span className="text-foreground min-w-0 truncate text-sm">
          <ScrollText>{tagName}</ScrollText>
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {tag.color ? (
          <span className="text-muted-foreground font-mono text-xs">
            {tag.color}
          </span>
        ) : (
          <span className="text-muted-foreground text-xs">{t`No color`}</span>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          disabled={disabled}
          icon={<Pencil className="h-3.5 w-3.5" />}
          aria-label={t`Rename ${tagName}`}
          tooltip={t`Rename`}
          onClick={() => setIsEditing(true)}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          disabled={disabled}
          icon={<X className="h-3.5 w-3.5" />}
          aria-label={t`Remove ${tagName}`}
          tooltip={t`Remove`}
          onClick={() => onRemove(index)}
        />
      </div>
    </div>
  );
}
