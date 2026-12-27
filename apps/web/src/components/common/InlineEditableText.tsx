"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { Pencil } from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";
import { cn } from "@hvelv/ui/lib/utils";

export type InlineEditableTextProps = {
  value: string;
  onCommit: (nextValue: string) => void | boolean | Promise<void | boolean>;
  onChange?: ((nextValue: string) => void) | undefined;
  onCancel?: (() => void) | undefined;
  disabled?: boolean | undefined;
  placeholder?: string | undefined;
  emptyDisplay?: ReactNode | undefined;
  emptyCommitValue?: string | undefined;
  startInEditMode?: boolean | undefined;
  editing?: boolean | undefined;
  onEditingChange?: ((editing: boolean) => void) | undefined;
  ariaLabel?: string | undefined;
  className?: string | undefined;
  buttonClassName?: string | undefined;
  inputClassName?: string | undefined;
  textClassName?: string | undefined;
  selectOnFocus?: boolean | undefined;
  showEditIcon?: boolean | undefined;
  editIconVisibility?: "always" | "hover" | undefined;
  editIconClassName?: string | undefined;
};

export function InlineEditableText({
  value,
  onCommit,
  onChange,
  onCancel,
  disabled = false,
  placeholder,
  emptyDisplay,
  emptyCommitValue,
  startInEditMode = false,
  editing,
  onEditingChange,
  ariaLabel,
  className,
  buttonClassName,
  inputClassName,
  textClassName,
  selectOnFocus = true,
  showEditIcon = true,
  editIconVisibility = "always",
  editIconClassName,
}: InlineEditableTextProps) {
  const isControlled = editing !== undefined;
  const [uncontrolledEditing, setUncontrolledEditing] =
    useState(startInEditMode);
  const isEditing = isControlled ? Boolean(editing) : uncontrolledEditing;

  const setEditing = useCallback(
    (next: boolean) => {
      if (!isControlled) {
        setUncontrolledEditing(next);
      }
      onEditingChange?.(next);
    },
    [isControlled, onEditingChange],
  );

  const [draft, setDraft] = useState(value);
  const [pendingValue, setPendingValue] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const valueRef = useRef(value);
  const ignoreBlurRef = useRef(false);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  const [prevValue, setPrevValue] = useState(value);
  const [prevIsEditing, setPrevIsEditing] = useState(isEditing);
  if (prevValue !== value || prevIsEditing !== isEditing) {
    const enteredEditing = isEditing && !prevIsEditing;
    const pendingSettled = pendingValue !== null && value === pendingValue;
    setPrevValue(value);
    setPrevIsEditing(isEditing);
    if (enteredEditing) {
      setPendingValue(null);
      setDraft(value);
    } else {
      if (pendingSettled) {
        setPendingValue(null);
      }
      if (!isEditing && (pendingValue === null || pendingSettled)) {
        setDraft(value);
      }
    }
  }

  useEffect(() => {
    if (!isEditing || disabled) return;
    const node = inputRef.current;
    if (!node) return;
    node.focus();
    node.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (selectOnFocus) {
      node.select();
    }
  }, [disabled, isEditing, selectOnFocus]);

  const startEditing = useCallback(() => {
    if (disabled) return;
    ignoreBlurRef.current = false;
    setPendingValue(null);
    setDraft(valueRef.current);
    setEditing(true);
  }, [disabled, setEditing]);

  const cancelEditing = useCallback(() => {
    ignoreBlurRef.current = true;
    setPendingValue(null);
    setDraft(valueRef.current);
    setEditing(false);
    onCancel?.();
  }, [onCancel, setEditing]);

  const commitEditing = useCallback(() => {
    if (ignoreBlurRef.current) {
      ignoreBlurRef.current = false;
      return;
    }

    const trimmed = draft.trim();
    const nextValue =
      trimmed ||
      (emptyCommitValue !== undefined ? emptyCommitValue : valueRef.current);

    setEditing(false);

    if (!trimmed && emptyCommitValue === undefined) {
      setPendingValue(null);
      setDraft(valueRef.current);
      return;
    }

    setDraft(nextValue);
    if (nextValue === valueRef.current) {
      setPendingValue(null);
      return;
    }

    setPendingValue(nextValue);
    void (async () => {
      try {
        const result = await onCommit(nextValue);
        if (result === false) {
          setPendingValue(null);
          setDraft(valueRef.current);
        }
      } catch {
        setPendingValue(null);
        setDraft(valueRef.current);
      }
    })();
  }, [draft, emptyCommitValue, onCommit, setEditing]);

  if (isEditing && !disabled) {
    return (
      <div className={cn("min-w-0", className)}>
        <Input
          ref={inputRef}
          value={draft}
          disabled={disabled}
          autoComplete="off"
          placeholder={placeholder}
          aria-label={ariaLabel}
          className={cn("h-8 font-medium", inputClassName)}
          onChange={(e) => {
            const next = e.target.value;
            setDraft(next);
            onChange?.(next);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              e.currentTarget.blur();
            }
            if (e.key === "Escape") {
              e.preventDefault();
              cancelEditing();
            }
          }}
          onBlur={() => {
            commitEditing();
          }}
        />
      </div>
    );
  }

  const displayValue = (pendingValue ?? value).trim();
  const showPencil = showEditIcon && !disabled;

  return (
    <div className={cn("min-w-0", className)}>
      <button
        type="button"
        disabled={disabled}
        onClick={startEditing}
        title={ariaLabel}
        className={cn(
          "group inline-flex max-w-full cursor-text items-center gap-1.5 rounded-md text-left transition-colors",
          "hover:bg-muted/60 focus-visible:ring-ring/40 focus-visible:ring-2 focus-visible:outline-none",
          "text-foreground",
          !displayValue && "text-muted-foreground",
          disabled && "pointer-events-none cursor-default opacity-60",
          buttonClassName,
        )}
        aria-label={ariaLabel}
      >
        <span className={cn("min-w-0 flex-1 break-words", textClassName)}>
          {displayValue
            ? displayValue
            : (emptyDisplay ?? placeholder ?? "\u00a0")}
        </span>
        {showPencil ? (
          <Pencil
            aria-hidden
            className={cn(
              "shrink-0 transition-opacity",
              editIconVisibility === "hover"
                ? "text-muted-foreground opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
                : "text-muted-foreground/60 group-hover:text-muted-foreground opacity-70 group-hover:opacity-100 group-focus-visible:opacity-100",
              editIconClassName ?? "h-3.5 w-3.5",
            )}
          />
        ) : null}
      </button>
    </div>
  );
}
