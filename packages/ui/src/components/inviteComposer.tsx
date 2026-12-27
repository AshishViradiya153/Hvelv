"use client";

import * as React from "react";

import {
  RichTextEditor,
  type RichTextEditorHandle,
  type RichTextState,
} from "../lib/richText/RichTextEditor";
import { cn } from "../lib/utils";
import { FormatToolbar } from "./formatToolbar";

const editorClassName = cn(
  "max-h-[240px] min-h-[120px] overflow-y-auto px-3 py-2 text-sm outline-none",
  "[&_p]:my-1 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0",
  "[&_ul]:my-1 [&_ul]:list-disc [&_ul]:pl-5",
  "[&_ol]:my-1 [&_ol]:list-decimal [&_ol]:pl-5",
  "[&_li]:my-0.5",
  "[&_a]:text-primary [&_a]:underline",
  "[&:focus]:outline-none",
);

export interface InviteComposerProps {
  readonly value: string;
  readonly onChange: (html: string) => void;
  readonly onCharacterCountChange?:
    ((count: number, isOverLimit: boolean) => void) | undefined;
  readonly maxLength?: number | undefined;
  readonly placeholder?: string | undefined;
  readonly id?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly autoFocus?: boolean | undefined;
  readonly className?: string | undefined;
  readonly editorAriaLabel?: string | undefined;
}

export function InviteComposer({
  value,
  onChange,
  onCharacterCountChange,
  maxLength = 2500,
  placeholder = "Add context for your recipients…",
  id,
  disabled = false,
  autoFocus = false,
  className,
  editorAriaLabel = "Personal message",
}: InviteComposerProps) {
  const onChangeRef = React.useRef(onChange);
  const onCharacterCountChangeRef = React.useRef(onCharacterCountChange);
  const syncedRef = React.useRef(value);
  const maxLengthRef = React.useRef(maxLength);
  const editorRef = React.useRef<RichTextEditorHandle | null>(null);
  const [state, setState] = React.useState<RichTextState | null>(null);

  React.useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  React.useEffect(() => {
    onCharacterCountChangeRef.current = onCharacterCountChange;
  }, [onCharacterCountChange]);

  React.useEffect(() => {
    maxLengthRef.current = maxLength;
  }, [maxLength]);

  const handleChange = (html: string) => {
    syncedRef.current = html;
    onChangeRef.current(html);
  };

  const handleStateChange = (next: RichTextState) => {
    setState(next);
    onCharacterCountChangeRef.current?.(
      next.characters,
      next.characters > maxLengthRef.current,
    );
  };

  return (
    <div className={className}>
      <div
        className={cn(
          "border-input bg-background overflow-hidden rounded-md border shadow-xs",
          "focus-within:border-ring focus-within:ring-ring/50 focus-within:ring-[1px]",
          disabled && "opacity-50",
        )}
      >
        <RichTextEditor
          editorRef={editorRef}
          value={value}
          onChange={handleChange}
          onStateChange={handleStateChange}
          id={id}
          disabled={disabled}
          autoFocus={autoFocus}
          placeholder={placeholder}
          ariaLabel={editorAriaLabel}
          maxLength={maxLength}
          className={editorClassName}
        />
        <FormatToolbar
          state={
            state ?? {
              bold: false,
              italic: false,
              strike: false,
              bulletList: false,
              orderedList: false,
              canUndo: false,
              canRedo: false,
              characters: 0,
              isEmpty: true,
              isOverLimit: false,
            }
          }
          onCommand={(command) => editorRef.current?.exec(command)}
          disabled={disabled}
        />
      </div>
    </div>
  );
}
