"use client";

import { MAX_ACCESS_CSV_BYTES } from "@hvelv/shared/lib/accessCsv";

import { CsvImportAddedNotice } from "./importAddedNotice";
import { CsvAccessListImportDropzone } from "./importDropzone";
import { CsvAccessListImportPreview } from "./importPreview";
import type { CsvAccessListImportProps } from "./types";
import { useCsvImportState } from "./useCsvImportState";

export function CsvAccessListImport({
  onImport,
  disabled = false,
  className,
  maxBytes = MAX_ACCESS_CSV_BYTES,
  copy: copyOverrides,
}: CsvAccessListImportProps) {
  const state = useCsvImportState({
    onImport,
    disabled,
    maxBytes,
    copy: copyOverrides,
  });

  if (state.phase === "preview" && state.pending) {
    return (
      <CsvAccessListImportPreview
        copy={state.copy}
        pending={state.pending}
        disabled={state.disabled}
        className={className}
        editingIndex={state.editingIndex}
        editValue={state.editValue}
        editError={state.editError}
        editInputRef={state.editInputRef}
        emails={state.emails}
        domains={state.domains}
        startEdit={state.startEdit}
        cancelEdit={state.cancelEdit}
        saveEdit={state.saveEdit}
        handleEditChange={state.handleEditChange}
        handleEditKeyDown={state.handleEditKeyDown}
        handleRemove={state.handleRemove}
        resetToIdle={state.resetToIdle}
        handleAdd={state.handleAdd}
      />
    );
  }

  if (state.phase === "added") {
    return (
      <CsvImportAddedNotice
        copy={state.copy}
        className={className}
        addedCount={state.addedCount}
      />
    );
  }

  return (
    <CsvAccessListImportDropzone
      copy={state.copy}
      phase={state.phase}
      disabled={state.disabled}
      className={className}
      isDragging={state.isDragging}
      error={state.error}
      inputRef={state.inputRef}
      openPicker={state.openPicker}
      handleDrop={state.handleDrop}
      handleDragOver={state.handleDragOver}
      handleDragEnter={state.handleDragEnter}
      handleDragLeave={state.handleDragLeave}
      handleFileChange={state.handleFileChange}
    />
  );
}

export type { CsvAccessListCopy, CsvAccessListImportProps } from "./types";
