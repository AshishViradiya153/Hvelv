"use client";

import * as React from "react";

import { Check, X } from "@hvelv/ui/components/icons";

import { cn } from "../../lib/utils";
import { Button } from "../button";
import { EditIcon } from "../icons";
import type { CsvAccessListCopy, PendingImport } from "./types";

interface ImportPreviewProps {
  readonly copy: CsvAccessListCopy;
  readonly pending: PendingImport;
  readonly disabled?: boolean | undefined;
  readonly className?: string | undefined;
  readonly editingIndex: number | null;
  readonly editValue: string;
  readonly editError: string | null;
  readonly editInputRef: React.RefObject<HTMLInputElement | null>;
  readonly emails: string[];
  readonly domains: string[];
  readonly startEdit: (index: number) => void;
  readonly cancelEdit: () => void;
  readonly saveEdit: () => void;
  readonly handleEditChange: (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => void;
  readonly handleEditKeyDown: (
    event: React.KeyboardEvent<HTMLInputElement>,
  ) => void;
  readonly handleRemove: (index: number) => void;
  readonly resetToIdle: () => void;
  readonly handleAdd: () => void;
}

export function CsvAccessListImportPreview({
  copy,
  pending,
  disabled,
  className,
  editingIndex,
  editValue,
  editError,
  editInputRef,
  emails,
  domains,
  startEdit,
  cancelEdit,
  saveEdit,
  handleEditChange,
  handleEditKeyDown,
  handleRemove,
  resetToIdle,
  handleAdd,
}: ImportPreviewProps) {
  return (
    <div
      className={cn(
        "bg-muted/30 rounded-lg border p-3",
        disabled && "opacity-60",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-foreground text-sm font-medium">
            {copy.ready(emails.length, domains.length)}
          </p>
          <p className="text-muted-foreground mt-0.5 truncate text-xs">
            {pending.fileName}
            {pending.duplicateCount > 0 ? (
              <span> · {copy.duplicatesSkipped(pending.duplicateCount)}</span>
            ) : null}
            {pending.invalidCount > 0 ? (
              <span> · {copy.invalidSkipped(pending.invalidCount)}</span>
            ) : null}
          </p>
        </div>
      </div>

      <ul className="mt-2 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
        {pending.items.map((item, index) =>
          editingIndex === index ? (
            <li
              key={item}
              className="bg-background border-foreground/10 flex items-center gap-1 rounded-md border px-1.5 py-0.5"
            >
              <input
                ref={editInputRef}
                value={editValue}
                placeholder={copy.editPlaceholder}
                aria-label={copy.editEntryLabel}
                aria-invalid={editError ? true : undefined}
                onChange={handleEditChange}
                onKeyDown={handleEditKeyDown}
                className="text-foreground w-44 bg-transparent text-xs outline-none"
              />
              <button
                type="button"
                aria-label={copy.saveLabel}
                onClick={saveEdit}
                disabled={disabled}
                className="text-muted-foreground hover:text-foreground flex size-3.5 shrink-0 items-center justify-center"
              >
                <Check className="size-3" />
              </button>
              <button
                type="button"
                aria-label={copy.cancelLabel}
                onClick={cancelEdit}
                disabled={disabled}
                className="text-muted-foreground hover:text-destructive flex size-3.5 shrink-0 items-center justify-center"
              >
                <X className="size-3" />
              </button>
            </li>
          ) : (
            <li
              key={item}
              className="group bg-background text-foreground border-foreground/10 relative flex items-center rounded-md border py-0.5 pr-1.5 pl-1.5 text-xs"
            >
              <span className="min-w-0">{item}</span>
              <span
                className={cn(
                  "bg-background absolute inset-y-0 right-0 flex items-center gap-0.5 rounded-r-md pr-1 pl-1 opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100",
                  "border-foreground/10 group-hover:border-l",
                )}
              >
                <button
                  type="button"
                  aria-label={copy.editLabel(item)}
                  onClick={() => startEdit(index)}
                  disabled={disabled}
                  className="text-muted-foreground hover:text-foreground flex size-4 shrink-0 items-center justify-center rounded-sm transition-colors"
                >
                  <EditIcon className="size-3" />
                </button>
                <button
                  type="button"
                  aria-label={copy.removeLabel(item)}
                  onClick={() => handleRemove(index)}
                  disabled={disabled}
                  className="text-muted-foreground hover:text-destructive flex size-4 shrink-0 items-center justify-center rounded-sm transition-colors"
                >
                  <X className="size-3" />
                </button>
              </span>
            </li>
          ),
        )}
      </ul>

      {editError ? (
        <p role="alert" className="text-destructive mt-1 text-xs">
          {editError}
        </p>
      ) : null}

      <div className="mt-3 flex items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          text={copy.clearLabel}
          onClick={resetToIdle}
          disabled={disabled}
        />
        <Button
          type="button"
          size="sm"
          text={copy.addLabel}
          onClick={handleAdd}
          disabled={disabled}
        />
      </div>
    </div>
  );
}
