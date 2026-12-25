"use client";

import * as React from "react";

import {
  normalizePromptUrl,
  PROMPT_URL_RULE_PATTERN,
} from "../lib/promptComposerUrls";
import { PillEditor, type PillEditorHandle } from "../lib/richText/PillEditor";
import { cn } from "../lib/utils";
import { PromptComposerLinkPill } from "./promptComposerLinkPill";

const EMPTY_PILL_VALUES: string[] = [];

export interface PromptComposerProps {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onSubmit: () => void;
  readonly onCancel?: (() => void) | undefined;
  readonly placeholder?: string | undefined;
  readonly hint?: React.ReactNode | undefined;
  readonly label?: React.ReactNode | undefined;
  readonly id?: string | undefined;
  readonly submitLabel?: string | undefined;
  readonly cancelLabel?: string | undefined;
  readonly loading?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly autoFocus?: boolean | undefined;
  readonly maxLength?: number | undefined;
  readonly className?: string | undefined;
  readonly editorAriaLabel?: string | undefined;
}

export function PromptComposer({
  value,
  onChange,
  onSubmit,
  onCancel,
  placeholder = "Describe what you need…",
  hint,
  label,
  id,
  submitLabel = "Submit",
  cancelLabel = "Cancel",
  loading = false,
  disabled = false,
  autoFocus = false,
  maxLength,
  className,
  editorAriaLabel = "Prompt",
}: PromptComposerProps) {
  const onChangeRef = React.useRef(onChange);
  const onSubmitRef = React.useRef(onSubmit);
  const syncedValueRef = React.useRef(value);
  const editorRef = React.useRef<PillEditorHandle | null>(null);
  const [isEmpty, setIsEmpty] = React.useState(true);
  const [isOverLimit, setIsOverLimit] = React.useState(false);

  React.useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  React.useEffect(() => {
    onSubmitRef.current = onSubmit;
  }, [onSubmit]);

  const isBusy = disabled || loading;
  const canSubmit = !isBusy && !isEmpty && !isOverLimit;

  const handleChange = (next: string) => {
    syncedValueRef.current = next;
    onChangeRef.current(next);
    setIsEmpty(next.trim().length === 0);
    setIsOverLimit(maxLength != null && next.length > maxLength);
  };

  return (
    <div className={cn("space-y-2", className)}>
      {label ? (
        <label
          htmlFor={id}
          className="text-foreground block text-sm font-medium"
        >
          {label}
        </label>
      ) : null}

      <div
        className={cn(
          "bg-muted/40 border-border overflow-hidden rounded-md border",
          "focus-within:ring-ring/40 focus-within:border-ring focus-within:ring-2",
          isBusy && "opacity-60",
        )}
      >
        <PillEditor
          editorRef={editorRef}
          kind="url"
          readAs="plainText"
          values={EMPTY_PILL_VALUES}
          onChange={(value) => handleChange(value)}
          parsePending={() => []}
          urlPattern={PROMPT_URL_RULE_PATTERN}
          urlValue={(raw) => normalizePromptUrl(raw) || null}
          renderPill={(href, actions) => (
            <PromptComposerLinkPill
              href={href}
              onRemove={actions.onRemove}
              onUnlink={actions.onUnlink}
            />
          )}
          placeholder={placeholder}
          id={id}
          disabled={isBusy}
          autoFocus={autoFocus}
          ariaLabel={editorAriaLabel}
          className="[&_:focus]:outline-none [&_p]:my-0"
        />

        <div className="border-border/60 bg-muted/20 flex items-center gap-3 border-t px-3 py-2">
          {hint ? (
            <p className="text-muted-foreground min-w-0 flex-1 text-xs">
              {hint}
            </p>
          ) : (
            <div className="flex-1" />
          )}

          <div className="flex shrink-0 items-center gap-3">
            {onCancel ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={onCancel}
                className="text-muted-foreground hover:text-foreground text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50"
              >
                {cancelLabel}
              </button>
            ) : null}
            <button
              type="button"
              disabled={!canSubmit}
              onClick={() => onSubmitRef.current()}
              className={cn(
                "text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                canSubmit
                  ? "text-primary hover:text-primary/80"
                  : "text-muted-foreground",
                loading && "text-primary/70",
              )}
            >
              {loading ? `${submitLabel}…` : submitLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
