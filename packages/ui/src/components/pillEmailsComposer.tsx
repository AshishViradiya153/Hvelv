"use client";

import * as React from "react";
import { toast } from "sonner";

import type { LucideIcon } from "@hvelv/ui/components/icons";

import { useFileDrop } from "../hooks/useFileDrop";
import { PillEditor, type PillEditorHandle } from "../lib/richText/PillEditor";
import type { RichTextPillKind } from "../lib/richText/pills";
import { cn } from "../lib/utils";
import { PillChip } from "./pillChip";

export interface PillEmailsComposerCoreProps {
  readonly ref?: React.Ref<PillEmailsComposerCoreHandle> | undefined;
  readonly values: string[];
  readonly onChange: (items: string[]) => void;
  readonly dedupe: (items: string[]) => string[];
  readonly parsePending: (text: string) => string[];
  readonly parseFile: (text: string) => string[];
  readonly fallbackParse: (text: string) => string[];
  readonly maxCsvBytes: number;
  readonly kind: RichTextPillKind;
  readonly icon: LucideIcon;
  readonly emptyFileMessage: string;
  readonly addedNoun: string;
  readonly placeholder?: string | undefined;
  readonly hint?: React.ReactNode | undefined;
  readonly label?: React.ReactNode | undefined;
  readonly id?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly autoFocus?: boolean | undefined;
  readonly className?: string | undefined;
  readonly editorAriaLabel?: string | undefined;
}

export type PillEmailsComposerCoreHandle = {
  commitPending: () => string[];
};

/** Shared pill-email composer: dedupe-on-emit, CSV/TXT drop import, and the
 * PillEditor wiring behind the access-list and recipient facades. */
export function PillEmailsComposerCore({
  values,
  onChange,
  dedupe,
  parsePending,
  parseFile,
  fallbackParse,
  maxCsvBytes,
  kind,
  icon: Icon,
  emptyFileMessage,
  addedNoun,
  placeholder,
  hint,
  label,
  id,
  disabled = false,
  autoFocus = false,
  className,
  editorAriaLabel,
  ref,
}: PillEmailsComposerCoreProps) {
  const onChangeRef = React.useRef(onChange);
  const valuesRef = React.useRef(values);
  const editorRef = React.useRef<PillEditorHandle | null>(null);

  React.useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  React.useEffect(() => {
    valuesRef.current = values;
  }, [values]);

  const emit = React.useCallback(
    (items: string[]) => {
      const next = dedupe(items);
      valuesRef.current = next;
      onChangeRef.current(next);
    },
    [dedupe],
  );

  const handleFileDrop = React.useCallback(
    async (file: File) => {
      const maxMb = Math.round(maxCsvBytes / (1024 * 1024));
      if (file.size > maxCsvBytes) {
        toast.error(`CSV file is too large. Maximum size is ${maxMb} MB.`);
        return;
      }
      try {
        const text = await file.text();
        const parsed = parseFile(text);
        const items = parsed.length > 0 ? parsed : fallbackParse(text);
        if (items.length === 0) {
          toast.error(emptyFileMessage);
          return;
        }
        emit([...valuesRef.current, ...items]);
        toast.success(`Added ${items.length} ${addedNoun}(s) from file`);
      } catch {
        toast.error("Could not read this file. Try a CSV or TXT file.");
      }
    },
    [addedNoun, emit, emptyFileMessage, fallbackParse, maxCsvBytes, parseFile],
  );

  const {
    isDragging,
    handleDragOver,
    handleDragEnter,
    handleDragLeave,
    handleDrop,
  } = useFileDrop({
    disabled,
    onDrop: handleFileDrop,
  });

  React.useImperativeHandle(
    ref,
    () => ({
      commitPending() {
        editorRef.current?.commitPending();
        return valuesRef.current;
      },
    }),
    [],
  );

  return (
    <div
      className="relative"
      onDragOver={handleDragOver}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <PillEditor
        editorRef={editorRef}
        kind={kind}
        values={values}
        onChange={(value) => emit(value)}
        parsePending={parsePending}
        renderPill={(entry, actions) => (
          <PillChip value={entry} icon={Icon} onRemove={actions.onRemove} />
        )}
        placeholder={placeholder}
        label={label}
        hint={hint}
        id={id}
        disabled={disabled}
        autoFocus={autoFocus}
        ariaLabel={editorAriaLabel}
        className={cn(
          className,
          isDragging && "ring-primary ring-2 ring-offset-1",
        )}
      />
      {isDragging ? (
        <div className="border-primary bg-primary/5 pointer-events-none absolute inset-0 flex items-center justify-center rounded-md border-2 border-dashed">
          <span className="text-primary bg-background rounded px-2 py-1 text-xs font-medium shadow">
            Drop CSV or TXT file here
          </span>
        </div>
      ) : null}
    </div>
  );
}
