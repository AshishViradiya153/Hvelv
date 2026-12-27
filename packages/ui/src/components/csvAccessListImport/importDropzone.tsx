"use client";

import * as React from "react";

import { UploadCloud } from "@hvelv/ui/components/icons";

import { cn } from "../../lib/utils";
import { Spinner } from "../spinner";
import type { CsvAccessListCopy, Phase } from "./types";

interface ImportDropzoneProps {
  readonly copy: CsvAccessListCopy;
  readonly phase: Phase;
  readonly disabled?: boolean | undefined;
  readonly className?: string | undefined;
  readonly isDragging: boolean;
  readonly error: string | null;
  readonly inputRef: React.RefObject<HTMLInputElement | null>;
  readonly openPicker: () => void;
  readonly handleDrop: (event: React.DragEvent<HTMLButtonElement>) => void;
  readonly handleDragOver: (event: React.DragEvent<HTMLButtonElement>) => void;
  readonly handleDragEnter: (event: React.DragEvent<HTMLButtonElement>) => void;
  readonly handleDragLeave: (event: React.DragEvent<HTMLButtonElement>) => void;
  readonly handleFileChange: (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => void;
}

export function CsvAccessListImportDropzone({
  copy,
  phase,
  disabled,
  className,
  isDragging,
  error,
  inputRef,
  openPicker,
  handleDrop,
  handleDragOver,
  handleDragEnter,
  handleDragLeave,
  handleFileChange,
}: ImportDropzoneProps) {
  return (
    <div className={cn("space-y-2", className)}>
      <button
        type="button"
        onClick={openPicker}
        onDragOver={handleDragOver}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        disabled={disabled}
        aria-label={copy.title}
        className={cn(
          "group flex w-full items-center gap-3 rounded-lg border border-dashed px-3 py-2.5 text-left transition-colors",
          isDragging
            ? "border-primary bg-primary/5"
            : "border-border hover:border-primary/60 hover:bg-muted/40",
          disabled && "cursor-not-allowed opacity-60",
        )}
      >
        {phase === "reading" ? (
          <Spinner className="text-muted-foreground size-4" />
        ) : (
          <UploadCloud className="text-muted-foreground size-4 shrink-0" />
        )}
        <span className="text-muted-foreground min-w-0 flex-1 text-xs">
          {phase === "reading" ? (
            copy.reading
          ) : (
            <>
              {copy.dropHint}{" "}
              <span className="text-foreground underline-offset-2 group-hover:underline">
                {copy.browse}
              </span>
            </>
          )}
        </span>
      </button>

      <input
        ref={inputRef}
        type="file"
        accept=".csv,.txt,text/csv,text/plain"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={handleFileChange}
      />

      {error ? (
        <p role="alert" className="text-destructive text-xs">
          {error}
        </p>
      ) : null}
    </div>
  );
}
