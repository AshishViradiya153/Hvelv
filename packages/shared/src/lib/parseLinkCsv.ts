import { parseCsvRows } from "./parseRecipientCsv.js";

export const MAX_BULK_LINK_ROWS = 50;

export const BULK_LINK_CSV_COLUMNS = [
  "name",
  "allow_list",
  "deny_list",
  "email_protection",
  "email_authentication",
  "view_notifications",
  "password",
  "expires_at",
  "allow_download",
  "pause_when_muted",
  "disable_playback_speed",
  "disable_fast_forward",
  "allow_folder_uploads",
  "manage_replace",
  "manage_version",
  "manage_delete",
  "custom_slug",
] as const;

export type BulkLinkCsvColumn = (typeof BULK_LINK_CSV_COLUMNS)[number];

export type BulkLinkCsvRow = Record<BulkLinkCsvColumn, string>;

const COLUMN_ALIASES: Record<string, BulkLinkCsvColumn> = {
  name: "name",
  "link name": "name",
  link_name: "name",
  title: "name",
  allow_list: "allow_list",
  allowlist: "allow_list",
  "allow list": "allow_list",
  recipient: "allow_list",
  recipients: "allow_list",
  email: "allow_list",
  emails: "allow_list",
  "email address": "allow_list",
  "e-mail": "allow_list",
  deny_list: "deny_list",
  denylist: "deny_list",
  "deny list": "deny_list",
  block_list: "deny_list",
  "block list": "deny_list",
  expires_at: "expires_at",
  expires: "expires_at",
  expiry: "expires_at",
  "expiry date": "expires_at",
  "expiration date": "expires_at",
  expiration: "expires_at",
  password: "password",
  pass: "password",
  allow_download: "allow_download",
  "allow download": "allow_download",
  download: "allow_download",
  email_protection: "email_protection",
  "email protection": "email_protection",
  email_protected: "email_protection",
  email_authentication: "email_authentication",
  "email authentication": "email_authentication",
  email_authenticated: "email_authentication",
  view_notifications: "view_notifications",
  "view notifications": "view_notifications",
  notifications: "view_notifications",
  enable_notification: "view_notifications",
  pause_when_muted: "pause_when_muted",
  "pause when muted": "pause_when_muted",
  disable_playback_speed: "disable_playback_speed",
  "disable playback speed": "disable_playback_speed",
  "disable playback speed change": "disable_playback_speed",
  disable_fast_forward: "disable_fast_forward",
  "disable fast forward": "disable_fast_forward",
  allow_folder_uploads: "allow_folder_uploads",
  "allow folder uploads": "allow_folder_uploads",
  folder_uploads: "allow_folder_uploads",
  "folder uploads": "allow_folder_uploads",
  folder_upload: "allow_folder_uploads",
  "folder upload": "allow_folder_uploads",
  viewer_folder_upload: "allow_folder_uploads",
  manage_replace: "manage_replace",
  "manage replace": "manage_replace",
  replace_uploads: "manage_replace",
  "replace uploads": "manage_replace",
  allow_replace: "manage_replace",
  "allow replace": "manage_replace",
  manage_version: "manage_version",
  "manage version": "manage_version",
  version_uploads: "manage_version",
  "version uploads": "manage_version",
  allow_version: "manage_version",
  "allow version": "manage_version",
  manage_delete: "manage_delete",
  "manage delete": "manage_delete",
  delete_uploads: "manage_delete",
  "delete uploads": "manage_delete",
  allow_delete: "manage_delete",
  "allow delete": "manage_delete",
  custom_slug: "custom_slug",
  slug: "custom_slug",
  key: "custom_slug",
  "custom slug": "custom_slug",
};

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ").replace(/_/g, " ");
}

function mapHeaderToColumn(header: string): BulkLinkCsvColumn | null {
  const normalized = normalizeHeader(header);
  const direct = Object.hasOwn(COLUMN_ALIASES, normalized)
    ? COLUMN_ALIASES[normalized]
    : null;
  if (direct) return direct;
  const underscored = normalized.replace(/ /g, "_");
  if (Object.hasOwn(COLUMN_ALIASES, underscored)) {
    return COLUMN_ALIASES[underscored] ?? null;
  }
  return null;
}

export function emptyBulkLinkCsvRow(): BulkLinkCsvRow {
  return {
    name: "",
    allow_list: "",
    deny_list: "",
    email_protection: "",
    email_authentication: "",
    view_notifications: "",
    password: "",
    expires_at: "",
    allow_download: "",
    pause_when_muted: "",
    disable_playback_speed: "",
    disable_fast_forward: "",
    allow_folder_uploads: "",
    manage_replace: "",
    manage_version: "",
    manage_delete: "",
    custom_slug: "",
  };
}

function isHeaderRow(row: string[]): boolean {
  if (row.length === 0) return false;
  const known = row.filter((cell) => mapHeaderToColumn(cell) !== null).length;
  if (known >= 2) return true;
  // A single-column file's header is still a header; otherwise it would be
  // read back as one bogus link row.
  return known === 1 && row.filter((cell) => cell.trim()).length === 1;
}

export interface LinkCsvParse {
  rows: BulkLinkCsvRow[];
  mappedColumns: BulkLinkCsvColumn[];
  ignoredColumns: string[];
  totalRowsScanned: number;
  truncated: boolean;
}

export function parseLinkCsv(text: string): LinkCsvParse {
  const trimmed = text.trim();
  const empty: LinkCsvParse = {
    rows: [],
    mappedColumns: [],
    ignoredColumns: [],
    totalRowsScanned: 0,
    truncated: false,
  };
  if (!trimmed) return empty;

  const rawRows = parseCsvRows(trimmed);
  const [firstRow] = rawRows;
  if (!firstRow) return empty;

  let dataRows: string[][];
  const columnIndexMap = new Map<number, BulkLinkCsvColumn>();
  const ignoredColumns: string[] = [];
  const mergedColumns: string[] = [];

  if (isHeaderRow(firstRow)) {
    const headers = firstRow;
    const firstIndexByColumn = new Map<BulkLinkCsvColumn, number>();
    headers.forEach((header, index) => {
      const col = mapHeaderToColumn(header);
      if (col) {
        const firstIndex = firstIndexByColumn.get(col);
        if (firstIndex !== undefined && firstIndex !== index) {
          const firstHeader = headers[firstIndex] ?? "";
          mergedColumns.push(`${firstHeader.trim()} + ${header.trim()}`);
        }
        if (firstIndex === undefined) firstIndexByColumn.set(col, index);
        columnIndexMap.set(index, col);
      } else if (header.trim()) {
        ignoredColumns.push(header.trim());
      }
    });
    dataRows = rawRows.slice(1);
  } else {
    const first = firstRow;
    if (first.length === 1) {
      columnIndexMap.set(0, "allow_list");
    } else if (first.length === 2) {
      columnIndexMap.set(0, "name");
      columnIndexMap.set(1, "allow_list");
    } else {
      BULK_LINK_CSV_COLUMNS.forEach((col, index) => {
        if (index < first.length) columnIndexMap.set(index, col);
      });
    }
    dataRows = rawRows;
  }

  const mappedColumns = [...new Set(columnIndexMap.values())];
  const rows: BulkLinkCsvRow[] = [];
  let truncated = false;

  for (const [rowIndex, raw] of dataRows.entries()) {
    if (!raw.some((cell) => cell.trim())) continue;
    const row = emptyBulkLinkCsvRow();
    columnIndexMap.forEach((col, index) => {
      const value = (raw[index] ?? "").trim();
      if (!value) return;
      row[col] = row[col] ? `${row[col]}, ${value}` : value;
    });
    rows.push(row);
    if (rows.length >= MAX_BULK_LINK_ROWS) {
      truncated = dataRows
        .slice(rowIndex + 1)
        .some((remaining) => remaining.some((cell) => cell.trim()));
      break;
    }
  }

  return {
    rows,
    mappedColumns,
    ignoredColumns: [...ignoredColumns, ...mergedColumns],
    totalRowsScanned: dataRows.length,
    truncated,
  };
}

export function isBulkLinkRowEmpty(row: BulkLinkCsvRow): boolean {
  return BULK_LINK_CSV_COLUMNS.every((col) => !row[col].trim());
}
