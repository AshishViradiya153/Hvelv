"use client";

import * as React from "react";

import { Send } from "@hvelv/ui/components/icons";

import {
  RichTextEditor,
  type RichTextEditorHandle,
  type RichTextState,
} from "../lib/richText/RichTextEditor";
import { cn, COMMENT_BODY_MAX_LENGTH } from "../lib/utils";
import { Button } from "./button";
import { FormatToolbar } from "./formatToolbar";

const shellClassName = "border-border bg-background border-t px-2 py-2";

const editorContentClassName = cn(
  "max-h-[240px] min-h-[44px] overflow-y-auto px-3 py-2 text-sm outline-none",
  "[&_p]:my-1 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0",
  "[&_ul]:my-1 [&_ul]:list-disc [&_ul]:pl-5",
  "[&_ol]:my-1 [&_ol]:list-decimal [&_ol]:pl-5",
  "[&_li]:my-0.5",
  "[&_a]:text-primary [&_a]:underline",
  "[&:focus]:outline-none",
);

export function CommentComposer({
  onSubmit,
  initialHtml = "",
  disabled = false,
  isSubmitting = false,
  autoFocus = false,
  placeholder = "Write a comment…",
  className,
  submitAriaLabel = "Send comment",
  editorAriaLabel = "Comment",
}: {
  /** Receives HTML; return `false` to keep the draft (e.g. server validation failed). */
  onSubmit: (html: string) => boolean | void | Promise<boolean | void>;
  initialHtml?: string | undefined;
  disabled?: boolean | undefined;
  isSubmitting?: boolean | undefined;
  autoFocus?: boolean | undefined;
  placeholder?: string | undefined;
  className?: string | undefined;
  submitAriaLabel?: string | undefined;
  editorAriaLabel?: string | undefined;
}) {
  const onSubmitRef = React.useRef(onSubmit);
  const initialHtmlRef = React.useRef(initialHtml);
  const editorRef = React.useRef<RichTextEditorHandle | null>(null);
  const [state, setState] = React.useState<RichTextState | null>(null);

  React.useEffect(() => {
    onSubmitRef.current = onSubmit;
  }, [onSubmit]);

  React.useEffect(() => {
    initialHtmlRef.current = initialHtml;
  }, [initialHtml]);

  const handleSubmit = React.useCallback(async () => {
    const editor = editorRef.current;
    if (!editor) return;

    const html = editor.getHtml();
    const ok = await onSubmitRef.current(html);
    if (ok === false) return;

    editor.clear();
  }, []);

  const isEmpty = state?.isEmpty ?? true;
  const isOverLimit = state?.isOverLimit ?? false;
  const canSubmit = !disabled && !isSubmitting && !isEmpty && !isOverLimit;

  const handleChange = React.useCallback((html: string) => {
    setState(null);
    // The editor owns the character count; the composer only tracks whether it
    // can submit.
    setState({
      bold: false,
      italic: false,
      strike: false,
      bulletList: false,
      orderedList: false,
      canUndo: html.length > 0,
      canRedo: false,
      characters: html.length,
      isEmpty: html.trim().length === 0,
      isOverLimit: false,
    });
  }, []);

  return (
    <div className={cn(shellClassName, className)}>
      <div
        className={cn(
          "bg-muted/40 border-border overflow-hidden rounded-md border",
          "focus-within:ring-ring/40 focus-within:border-ring focus-within:ring-2",
          (disabled || isSubmitting) && "opacity-60",
        )}
      >
        <RichTextEditor
          editorRef={editorRef}
          value={initialHtml}
          onChange={handleChange}
          onStateChange={setState}
          disabled={disabled || isSubmitting}
          autoFocus={autoFocus}
          placeholder={placeholder}
          ariaLabel={editorAriaLabel}
          maxLength={COMMENT_BODY_MAX_LENGTH}
          className={editorContentClassName}
          onSubmitShortcut={() => {
            if (canSubmit) {
              void handleSubmit();
            }
          }}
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
          disabled={disabled || isSubmitting}
          maxLength={COMMENT_BODY_MAX_LENGTH}
          trailing={
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={!canSubmit || isSubmitting}
              loading={isSubmitting}
              onClick={() => void handleSubmit()}
              icon={<Send className="size-3.5" />}
              aria-label={submitAriaLabel}
              className="size-7 min-w-7 shrink-0 p-0"
            />
          }
        />
      </div>
    </div>
  );
}
