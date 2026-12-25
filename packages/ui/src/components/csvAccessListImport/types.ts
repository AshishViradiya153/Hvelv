"use client";

export interface CsvAccessListCopy {
  title: string;
  dropHint: string;
  browse: string;
  reading: string;
  addLabel: string;
  clearLabel: string;
  noValidEntries: string;
  unreadable: string;
  tooLarge: (maxMb: number) => string;
  added: (count: number) => string;
  ready: (emails: number, domains: number) => string;
  duplicatesSkipped: (count: number) => string;
  invalidSkipped: (count: number) => string;
  removeLabel: (item: string) => string;
  editLabel: (item: string) => string;
  editEntryLabel: string;
  editPlaceholder: string;
  saveLabel: string;
  cancelLabel: string;
  invalidEntry: string;
  duplicateEntry: string;
}

export const DEFAULT_COPY: CsvAccessListCopy = {
  title: "Import from CSV",
  dropHint: "Drop a .csv or .txt file here, or",
  browse: "browse",
  reading: "Reading file…",
  addLabel: "Add to list",
  clearLabel: "Clear",
  noValidEntries: "No valid emails or domains found in this file.",
  unreadable: "Could not read this file. Try a .csv or .txt file.",
  tooLarge: (maxMb) => `File is too large. Maximum size is ${maxMb} MB.`,
  added: (count) => `Added ${count} entr${count === 1 ? "y" : "ies"}`,
  ready: (emails, domains) => {
    const parts: string[] = [];
    if (emails > 0) {
      parts.push(`${emails} email${emails === 1 ? "" : "s"}`);
    }
    if (domains > 0) {
      parts.push(`${domains} domain${domains === 1 ? "" : "s"}`);
    }
    return `Ready to add ${parts.join(" and ")}`;
  },
  duplicatesSkipped: (count) =>
    `${count} duplicate${count === 1 ? "" : "s"} skipped`,
  invalidSkipped: (count) => `${count} row${count === 1 ? "" : "s"} skipped`,
  removeLabel: (item) => `Remove ${item}`,
  editLabel: (item) => `Edit ${item}`,
  editEntryLabel: "Edit entry",
  editPlaceholder: "user@example.com or @example.com",
  saveLabel: "Save",
  cancelLabel: "Cancel",
  invalidEntry: "Enter a valid email or domain.",
  duplicateEntry: "This entry is already in the list.",
};

export interface CsvAccessListImportProps {
  /** Receives the reviewed, deduped entries (never the raw parsed rows). */
  readonly onImport: (items: string[]) => void;
  readonly disabled?: boolean | undefined;
  readonly className?: string | undefined;
  readonly maxBytes?: number | undefined;
  /** Localized copy; falls back to English for any omitted key. */
  readonly copy?: Partial<CsvAccessListCopy> | undefined;
}

export interface PendingImport {
  items: string[];
  fileName: string;
  duplicateCount: number;
  invalidCount: number;
}

export type Phase = "idle" | "reading" | "preview" | "added";
