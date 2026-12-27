import { msg } from "@lingui/core/macro";

import {
  accessListConflicts,
  parseAccessInput,
} from "@hvelv/shared/lib/accessList";
import { isValidCsvBool, parseCsvBool } from "@hvelv/shared/lib/csvBool";
import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";
import {
  BULK_LINK_CSV_COLUMNS,
  isBulkLinkRowEmpty,
  type BulkLinkCsvColumn,
  type BulkLinkCsvRow,
} from "@hvelv/shared/lib/parseLinkCsv";

import {
  isValidExpiresAt,
  normalizeExpiresAt,
  type DraftRow,
} from "@/features/links/shared/bulk/bulkCreateLinkMapper.ts";
import {
  BOOL_CSV_COLUMNS,
  getLinkCreateContext,
  isCsvColumnAllowed,
} from "@/features/links/shared/core/linkCreateContext.ts";
import {
  processSlug,
  validateLinkSlug,
} from "@/features/links/shared/utils/linkSlugValidation.ts";
import { defined } from "@/lib/defined";

function validateAccessListField(
  value: string,
  column: "allow_list" | "deny_list",
  fieldErrors: Partial<Record<BulkLinkCsvColumn, string>>,
  translate: MsgTr,
): boolean {
  if (!value.trim()) return true;
  const parsed = parseAccessInput(value);
  if (parsed.invalid.length > 0) {
    const invalidList = parsed.invalid.slice(0, 2).join(", ");
    fieldErrors[column] = translate(msg`Invalid: ${invalidList}`);
    return false;
  }
  return true;
}
export interface RowValidationOptions {
  /** Translator for field error messages. */
  translate: MsgTr;
  isDataroom?: boolean | undefined;
  documentType?: string | null | undefined;
  documentDownloadOnly?: boolean | undefined;
  fileRequestMode?: boolean | undefined;
  /** Collect or dataroom-upload preset - email lock matches core. */
  lockUploaderEmail?: boolean | undefined;
  usedSlugs?: Set<string> | undefined;
  timeZone?: string | undefined;
}
function validateRow(
  cells: BulkLinkCsvRow,
  options: RowValidationOptions,
): DraftRow["validation"] {
  const fieldErrors: Partial<Record<BulkLinkCsvColumn, string>> = {};
  const ctx = getLinkCreateContext({
    isDataroom: options.isDataroom,
    documentType: options.documentType,
    documentDownloadOnly: options.documentDownloadOnly,
    fileRequestMode: options.fileRequestMode,
  });
  if (isBulkLinkRowEmpty(cells)) {
    return { status: "empty", fieldErrors };
  }
  const translate = options.translate;
  let hasError = false;
  for (const col of BULK_LINK_CSV_COLUMNS) {
    if (!isCsvColumnAllowed(col, ctx) && cells[col].trim()) {
      fieldErrors[col] = translate(msg`Not available for this resource type`);
      hasError = true;
    }
  }
  if (cells.name.trim().length > 255) {
    fieldErrors.name = translate(msg`Name must be 255 characters or fewer`);
    hasError = true;
  }
  if (
    !validateAccessListField(
      cells.allow_list,
      "allow_list",
      fieldErrors,
      translate,
    ) ||
    !validateAccessListField(
      cells.deny_list,
      "deny_list",
      fieldErrors,
      translate,
    )
  ) {
    hasError = true;
  }
  if (cells.allow_list.trim() && cells.deny_list.trim()) {
    const conflicts = accessListConflicts(cells.allow_list, cells.deny_list);
    if (conflicts.length > 0) {
      fieldErrors.allow_list = translate(msg`Conflicts with deny list`);
      fieldErrors.deny_list = translate(msg`Conflicts with allow list`);
      hasError = true;
    }
  }
  const timeZone = options.timeZone ?? "UTC";
  if (
    cells.expires_at.trim() &&
    !isValidExpiresAt(cells.expires_at, timeZone)
  ) {
    fieldErrors.expires_at = translate(msg`Invalid date (use YYYY-MM-DD)`);
    hasError = true;
  } else if (cells.expires_at.trim()) {
    const normalized = normalizeExpiresAt(cells.expires_at, timeZone);
    if (normalized && new Date(normalized).getTime() <= Date.now()) {
      fieldErrors.expires_at = translate(msg`Date is in the past`);
      hasError = true;
    }
  }
  if (
    isCsvColumnAllowed("allow_download", ctx) &&
    cells.allow_download.trim() &&
    !isValidCsvBool(cells.allow_download)
  ) {
    fieldErrors.allow_download = translate(msg`Use true or false`);
    hasError = true;
  }
  for (const col of BOOL_CSV_COLUMNS) {
    if (!isCsvColumnAllowed(col, ctx)) continue;
    if (col === "allow_download") continue;
    const value = cells[col].trim();
    if (value && !isValidCsvBool(value)) {
      fieldErrors[col] = translate(msg`Use true or false`);
      hasError = true;
    }
  }
  const lockUploaderEmail = Boolean(
    options.lockUploaderEmail ?? options.fileRequestMode,
  );
  if (lockUploaderEmail && cells.email_protection.trim()) {
    if (parseCsvBool(cells.email_protection) === false) {
      fieldErrors.email_protection = translate(
        msg`Upload links require email protection`,
      );
      hasError = true;
    }
  }
  if (lockUploaderEmail && cells.email_authentication.trim()) {
    if (parseCsvBool(cells.email_authentication) === false) {
      fieldErrors.email_authentication = translate(
        msg`Upload links require email authentication`,
      );
      hasError = true;
    }
  }
  if (options.fileRequestMode || options.isDataroom) {
    const replaceOn = parseCsvBool(cells.manage_replace) === true;
    const versionOn = parseCsvBool(cells.manage_version) === true;
    if (replaceOn && versionOn) {
      fieldErrors.manage_version = translate(
        msg`Use replace or version, not both`,
      );
      hasError = true;
    }
  }
  if (cells.custom_slug.trim()) {
    const slugError = validateLinkSlug(cells.custom_slug.trim());
    const canonicalSlug = processSlug(cells.custom_slug.trim());
    if (slugError) {
      fieldErrors.custom_slug = translate(slugError);
      hasError = true;
    } else if (canonicalSlug && options.usedSlugs?.has(canonicalSlug)) {
      fieldErrors.custom_slug = translate(msg`Duplicate slug in this batch`);
      hasError = true;
    }
  }
  if (hasError) {
    return { status: "error", fieldErrors };
  }
  return { status: "valid", fieldErrors };
}
export function validateRows(
  rows: Array<Pick<DraftRow, "id" | "sourceRowNumber" | "cells">>,
  options: RowValidationOptions,
): DraftRow[] {
  const usedSlugs = new Set<string>();
  return rows.map((row) => {
    const validation = validateRow(row.cells, {
      ...options,
      usedSlugs,
    });
    if (validation.status === "valid" && row.cells.custom_slug.trim()) {
      const canonicalSlug = processSlug(row.cells.custom_slug.trim());
      if (canonicalSlug) usedSlugs.add(canonicalSlug);
    }
    return { ...row, validation };
  });
}
function claimedSlug(row: DraftRow): string | null {
  if (row.validation.status !== "valid") return null;
  const slug = row.cells.custom_slug.trim();
  return slug ? processSlug(slug) : null;
}
/** Patch one edited row; full pass when slug claims can reshuffle. */
export function validateRowsIncremental(
  prev: DraftRow[],
  nextDraft: Array<Pick<DraftRow, "id" | "sourceRowNumber" | "cells">>,
  changedIndex: number,
  changedColumn: keyof BulkLinkCsvRow,
  options: RowValidationOptions,
): DraftRow[] {
  if (
    changedIndex < 0 ||
    changedIndex >= nextDraft.length ||
    prev.length !== nextDraft.length
  ) {
    return validateRows(nextDraft, options);
  }
  if (changedColumn === "custom_slug") {
    return validateRows(nextDraft, options);
  }
  const usedSlugs = new Set<string>();
  for (let i = 0; i < prev.length; i++) {
    if (i === changedIndex) continue;
    const claim = claimedSlug(defined(prev[i]));
    if (claim) usedSlugs.add(claim);
  }
  const before = defined(prev[changedIndex]);
  const changed = defined(nextDraft[changedIndex]);
  const validation = validateRow(changed.cells, {
    ...options,
    usedSlugs,
  });
  const patched: DraftRow = { ...changed, validation };
  const hadSlug =
    Boolean(before.cells.custom_slug.trim()) ||
    Boolean(changed.cells.custom_slug.trim());
  // Claim order is left-to-right; status/slug-error flips need a full pass.
  if (
    claimedSlug(before) !== claimedSlug(patched) ||
    (hadSlug &&
      (before.validation.status !== patched.validation.status ||
        before.validation.fieldErrors.custom_slug !==
          patched.validation.fieldErrors.custom_slug))
  ) {
    return validateRows(nextDraft, options);
  }
  return nextDraft.map((row, i) =>
    i === changedIndex
      ? patched
      : { ...row, validation: defined(prev[i]).validation },
  );
}
function rowValidationKey(row: DraftRow): string {
  const errs = Object.entries(row.validation.fieldErrors)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}:${v}`)
    .join("|");
  return `${row.validation.status}|${errs}`;
}
export function dirtyValidationRows(
  prev: DraftRow[],
  next: DraftRow[],
): string[] {
  const dirty: string[] = [];
  for (let i = 0; i < next.length; i++) {
    const before = prev[i];
    const after = next[i];
    if (!before || !after) continue;
    if (rowValidationKey(before) !== rowValidationKey(after)) {
      dirty.push(after.id);
    }
  }
  return dirty;
}
export function rowSummary(rows: DraftRow[]) {
  let valid = 0;
  let error = 0;
  let empty = 0;
  for (const row of rows) {
    switch (row.validation.status) {
      case "valid":
        valid += 1;
        break;
      case "error":
        error += 1;
        break;
      case "empty":
        empty += 1;
        break;
    }
  }
  return { valid, error, empty };
}
