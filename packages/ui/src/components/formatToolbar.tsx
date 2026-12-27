"use client";

import * as React from "react";

import {
  Bold,
  Italic,
  List,
  ListOrdered,
  Redo2,
  Strikethrough,
  Undo2,
} from "@hvelv/ui/components/icons";

import type {
  RichTextCommand,
  RichTextState,
} from "../lib/richText/RichTextEditor";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { Separator } from "./separator";

export const richTextToolbarClassName = "size-7 min-w-7 shrink-0 p-0";
export const richTextToolbarActiveClass =
  "bg-primary text-primary-foreground border-primary";

function preventFocusSteal(event: React.MouseEvent) {
  event.preventDefault();
}

function FormatButton({
  active,
  disabled,
  onCommand,
  icon,
  label,
}: {
  active: boolean;
  disabled?: boolean | undefined;
  onCommand: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={disabled}
      onMouseDown={preventFocusSteal}
      onClick={() => {
        if (disabled) return;
        onCommand();
      }}
      icon={icon}
      tooltip={label}
      aria-label={label}
      aria-pressed={active}
      className={cn(
        richTextToolbarClassName,
        active && richTextToolbarActiveClass,
      )}
    />
  );
}

export function FormatToolbar({
  state,
  onCommand,
  disabled,
  maxLength,
  trailing,
}: {
  state: RichTextState;
  onCommand: (command: RichTextCommand) => void;
  disabled?: boolean | undefined;
  maxLength?: number | undefined;
  trailing?: React.ReactNode | undefined;
}) {
  const runCommand = (command: RichTextCommand) => {
    if (disabled) return;
    onCommand(command);
  };

  return (
    <div className="border-border flex items-center gap-1 border-t px-2 py-1.5">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-0.5">
        <FormatButton
          active={state.bold}
          disabled={disabled}
          label="Bold"
          icon={<Bold className="size-3.5" />}
          onCommand={() => runCommand("bold")}
        />
        <FormatButton
          active={state.italic}
          disabled={disabled}
          label="Italic"
          icon={<Italic className="size-3.5" />}
          onCommand={() => runCommand("italic")}
        />
        <FormatButton
          active={state.strike}
          disabled={disabled}
          label="Strikethrough"
          icon={<Strikethrough className="size-3.5" />}
          onCommand={() => runCommand("strike")}
        />

        <Separator orientation="vertical" className="mx-0.5 h-3.5" />

        <FormatButton
          active={state.bulletList}
          disabled={disabled}
          label="Bullet list"
          icon={<List className="size-3.5" />}
          onCommand={() => runCommand("bulletList")}
        />
        <FormatButton
          active={state.orderedList}
          disabled={disabled}
          label="Numbered list"
          icon={<ListOrdered className="size-3.5" />}
          onCommand={() => runCommand("orderedList")}
        />

        <Separator orientation="vertical" className="mx-0.5 h-3.5" />

        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={disabled || !state.canUndo}
          onMouseDown={preventFocusSteal}
          onClick={() => runCommand("undo")}
          icon={<Undo2 className="size-3.5" />}
          aria-label="Undo"
          tooltip="Undo"
          className={richTextToolbarClassName}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={disabled || !state.canRedo}
          onMouseDown={preventFocusSteal}
          onClick={() => runCommand("redo")}
          icon={<Redo2 className="size-3.5" />}
          aria-label="Redo"
          tooltip="Redo"
          className={richTextToolbarClassName}
        />

        {maxLength != null && state.isOverLimit ? (
          <span className="text-destructive ml-1 text-xs tabular-nums">
            {state.characters}/{maxLength}
          </span>
        ) : null}
      </div>

      {trailing}
    </div>
  );
}
