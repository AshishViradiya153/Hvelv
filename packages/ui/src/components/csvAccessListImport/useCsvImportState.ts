"use client";

import * as React from "react";

import {
  MAX_ACCESS_CSV_BYTES,
  parseAccessCsv,
} from "@hvelv/shared/lib/accessCsv";
import { normalizeAccessEntry } from "@hvelv/shared/lib/accessList";

import {
  DEFAULT_COPY,
  type CsvAccessListCopy,
  type CsvAccessListImportProps,
  type PendingImport,
  type Phase,
} from "./types";

export function useCsvImportState({
  onImport,
  disabled,
  maxBytes = MAX_ACCESS_CSV_BYTES,
  copy: copyOverrides,
}: Pick<
  CsvAccessListImportProps,
  "onImport" | "disabled" | "maxBytes" | "copy"
>) {
  const copy = React.useMemo<CsvAccessListCopy>(
    () => ({
      ...DEFAULT_COPY,
      ...Object.fromEntries(
        Object.entries(copyOverrides ?? {}).filter(([, v]) => v !== ""),
      ),
    }),
    [copyOverrides],
  );

  const [phase, setPhase] = React.useState<Phase>("idle");
  const [pending, setPending] = React.useState<PendingImport | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [addedCount, setAddedCount] = React.useState(0);

  const [editingIndex, setEditingIndex] = React.useState<number | null>(null);
  const [editValue, setEditValue] = React.useState("");
  const [editError, setEditError] = React.useState<string | null>(null);
  const editInputRef = React.useRef<HTMLInputElement>(null);

  const inputRef = React.useRef<HTMLInputElement>(null);
  const addedTimerRef = React.useRef<number | null>(null);

  const clearAddedTimer = React.useCallback(() => {
    if (addedTimerRef.current != null) {
      window.clearTimeout(addedTimerRef.current);
      addedTimerRef.current = null;
    }
  }, []);

  const maxBytesMb = Math.round(maxBytes / (1024 * 1024));

  React.useEffect(() => {
    return () => {
      if (addedTimerRef.current != null) {
        window.clearTimeout(addedTimerRef.current);
      }
    };
  }, []);

  React.useEffect(() => {
    if (editingIndex == null) return;
    editInputRef.current?.focus();
    editInputRef.current?.select();
  }, [editingIndex]);

  const readFile = React.useCallback(
    async (file: File) => {
      clearAddedTimer();
      setError(null);
      if (file.size > maxBytes) {
        setError(copy.tooLarge(maxBytesMb));
        return;
      }

      setPhase("reading");

      try {
        const parsed = parseAccessCsv(await file.text());
        if (parsed.items.length === 0) {
          setPending(null);
          setError(copy.noValidEntries);
          setPhase("idle");
          return;
        }
        setPending({
          items: parsed.items,
          fileName: file.name,
          duplicateCount: parsed.duplicateCount,
          invalidCount: parsed.invalidCount,
        });
        setEditingIndex(null);
        setEditError(null);
        setPhase("preview");
      } catch {
        setPending(null);
        setError(copy.unreadable);
        setPhase("idle");
      }
    },
    [copy, maxBytes, maxBytesMb, clearAddedTimer],
  );

  const openPicker = React.useCallback(() => {
    if (disabled) return;
    inputRef.current?.click();
  }, [disabled]);

  const handleDrop = React.useCallback(
    (event: React.DragEvent<HTMLButtonElement>) => {
      event.preventDefault();
      setIsDragging(false);
      if (disabled) return;
      const file = event.dataTransfer.files[0];
      if (file) void readFile(file);
    },
    [disabled, readFile],
  );

  const handleFileChange = React.useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (file) void readFile(file);
    },
    [readFile],
  );

  const handleDragOver = React.useCallback(
    (event: React.DragEvent<HTMLButtonElement>) => {
      event.preventDefault();
      if (!disabled) setIsDragging(true);
    },
    [disabled],
  );

  const handleDragEnter = React.useCallback(
    (event: React.DragEvent<HTMLButtonElement>) => {
      event.preventDefault();
      if (!disabled) setIsDragging(true);
    },
    [disabled],
  );

  const handleDragLeave = React.useCallback(
    (event: React.DragEvent<HTMLButtonElement>) => {
      event.preventDefault();
      setIsDragging(false);
    },
    [],
  );

  const resetToIdle = React.useCallback(() => {
    clearAddedTimer();
    setPending(null);
    setError(null);
    setEditingIndex(null);
    setEditValue("");
    setEditError(null);
    setPhase("idle");
  }, [clearAddedTimer]);

  const handleAdd = React.useCallback(() => {
    if (!pending || pending.items.length === 0) return;
    clearAddedTimer();
    onImport(pending.items);
    setAddedCount(pending.items.length);
    resetToIdle();
    setPhase("added");
    addedTimerRef.current = window.setTimeout(() => setPhase("idle"), 3200);
  }, [pending, onImport, resetToIdle, clearAddedTimer]);

  const handleRemove = React.useCallback(
    (index: number) => {
      if (!pending) return;
      const next = pending.items.filter((_, i) => i !== index);
      if (next.length === 0) {
        resetToIdle();
        return;
      }
      setPending({ ...pending, items: next });
      if (editingIndex === index) {
        setEditError(null);
      }
      setEditingIndex((current) => {
        if (current === index) return null;
        if (current != null && current > index) return current - 1;
        return current;
      });
    },
    [pending, editingIndex, resetToIdle],
  );

  const startEdit = React.useCallback(
    (index: number) => {
      if (!pending) return;
      setEditingIndex(index);
      setEditValue(pending.items[index] ?? "");
      setEditError(null);
    },
    [pending],
  );

  const cancelEdit = React.useCallback(() => {
    setEditingIndex(null);
    setEditValue("");
    setEditError(null);
  }, []);

  const saveEdit = React.useCallback(() => {
    if (editingIndex == null || !pending) return;
    const normalized = normalizeAccessEntry(editValue);
    if (!normalized) {
      setEditError(copy.invalidEntry);
      return;
    }
    if (
      pending.items.some((item, i) => i !== editingIndex && item === normalized)
    ) {
      setEditError(copy.duplicateEntry);
      return;
    }
    setPending({
      ...pending,
      items: pending.items.map((item, i) =>
        i === editingIndex ? normalized : item,
      ),
    });
    setEditingIndex(null);
    setEditValue("");
    setEditError(null);
  }, [editingIndex, pending, editValue, copy]);

  const handleEditChange = React.useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setEditValue(event.target.value);
      setEditError(null);
    },
    [],
  );

  const handleEditKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Enter") {
        event.preventDefault();
        saveEdit();
      } else if (event.key === "Escape") {
        cancelEdit();
      }
    },
    [saveEdit, cancelEdit],
  );

  // Single linear pass; `pending.items` are already normalized (lowercase,
  // domains prefixed with `@`), so classify in O(1) with no re-normalization.
  const { emails, domains } = React.useMemo(() => {
    const emails: string[] = [];
    const domains: string[] = [];
    for (const item of pending?.items ?? []) {
      if (item.startsWith("@")) domains.push(item);
      else emails.push(item);
    }
    return { emails, domains };
  }, [pending]);

  return {
    copy,
    disabled,
    phase,
    pending,
    error,
    isDragging,
    addedCount,
    editingIndex,
    editValue,
    editError,
    editInputRef,
    inputRef,
    maxBytesMb,
    emails,
    domains,
    openPicker,
    handleDrop,
    handleFileChange,
    handleDragOver,
    handleDragEnter,
    handleDragLeave,
    resetToIdle,
    handleAdd,
    handleRemove,
    startEdit,
    cancelEdit,
    saveEdit,
    handleEditChange,
    handleEditKeyDown,
  };
}
