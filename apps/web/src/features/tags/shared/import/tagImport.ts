import { msg, plural } from "@lingui/core/macro";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { TAG_COLOR_PATTERN } from "@hvelv/shared/lib/tagColor";
import { TAG_IMPORT_LIMITS } from "@hvelv/shared/lib/tagImportLimits";

import { tagNameKey } from "@/features/tags/shared/nameKey";
import {
  findSheetColumn,
  normalizeSheetHeader,
  sheetCellText,
} from "@/lib/utils/file/sheets/rows";

export { TAG_IMPORT_LIMITS };

/** Mirrors the Tag.name column and the API schema's max length. */
export const TAG_NAME_MAX_LENGTH = 255;

export type TagNameProblem =
  { kind: "empty" } | { kind: "too_long" } | { kind: "duplicate"; key: string };

/** Structural name checks shared by sheet parsing, list validation and inline editing. */
export function tagNameProblem(
  name: string,
  isTaken: (key: string) => boolean,
): TagNameProblem | null {
  const trimmed = name.trim();
  if (!trimmed) return { kind: "empty" };
  if (trimmed.length > TAG_NAME_MAX_LENGTH) return { kind: "too_long" };
  const key = tagNameKey(trimmed);
  if (isTaken(key)) return { kind: "duplicate", key };
  return null;
}

export type ImportedTag = {
  name: string;
  color: string | null;
};

export type TagImport = {
  tags: ImportedTag[];
  errors: string[];
};

export type TagImportSheetRow = Record<string, unknown>;

/* eslint-disable lingui/no-unlocalized-strings -- header match keys */
const NAME_CANDIDATES = ["tag name", "tag", "name", "title", "label"] as const;

const COLOR_CANDIDATES = [
  "color",
  "colour",
  "tag color",
  "tag colour",
  "hex",
  "hex color",
  "hex colour",
  "color hex",
  "colour hex",
  "color (optional)",
  "colour (optional)",
] as const;
/* eslint-enable lingui/no-unlocalized-strings */

/** English match keys plus this locale's template headers, so localized templates parse back. */
function tagHeaderCandidates(translate: MsgTr) {
  return {
    name: [...NAME_CANDIDATES, translate(msg`Tag Name`)],
    color: [...COLOR_CANDIDATES, translate(msg`Color`)],
  };
}

const NAMED_COLORS: Record<string, string> = {
  gray: "#737373",
  grey: "#737373",
  red: "#fb2c36",
  orange: "#ff6900",
  amber: "#fd9a00",
  yellow: "#efb100",
  lime: "#7ccf00",
  green: "#00c951",
  emerald: "#00bc7d",
  teal: "#00bba7",
  cyan: "#00b8db",
  sky: "#00a6f4",
  blue: "#2b7fff",
  indigo: "#615fff",
  violet: "#8e51ff",
  purple: "#ad46ff",
  fuchsia: "#e12afb",
  rose: "#ff2056",
  brown: "#a16207",
  navy: "#1e40af",
  mint: "#4ade80",
  "deep purple": "#4c1d95",
};

const MAX_ERRORS = 100;

/** Normalize a palette name or hex code; null = no color, undefined = invalid. */
function normalizeColor(raw: string): string | null | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const namedKey = normalizeSheetHeader(trimmed);
  const named = Object.hasOwn(NAMED_COLORS, namedKey)
    ? NAMED_COLORS[namedKey]
    : undefined;
  if (named) return named;

  const hashless = trimmed.startsWith("#") ? trimmed.slice(1) : trimmed;
  if (/^[0-9a-f]{6}$/i.test(hashless)) {
    return `#${hashless.toLowerCase()}`;
  }
  if (trimmed.startsWith("#") && /^[0-9a-f]{3}$/i.test(hashless)) {
    const expanded = [...hashless].map((char) => char + char).join("");
    return `#${expanded.toLowerCase()}`;
  }
  return undefined;
}

export function parseTagImportRows(
  rows: TagImportSheetRow[],
  translate: MsgTr,
): TagImport {
  if (rows.length === 0) {
    return {
      tags: [],
      errors: [translate(msg`Spreadsheet is empty.`)],
    };
  }

  const headers = Object.keys(rows[0] ?? {});
  if (headers.length === 0) {
    return {
      tags: [],
      errors: [translate(msg`Spreadsheet is empty.`)],
    };
  }

  const candidates = tagHeaderCandidates(translate);
  const nameCol = findSheetColumn(headers, candidates.name);
  const colorCol = findSheetColumn(headers, candidates.color);
  if (!nameCol) {
    return {
      tags: [],
      errors: [
        translate(
          msg`Unrecognized columns. Include a Tag Name column, and optionally a Color column.`,
        ),
      ],
    };
  }

  const tags: ImportedTag[] = [];
  const errors: string[] = [];
  let omittedErrors = 0;
  const addError = (message: string) => {
    if (errors.length < MAX_ERRORS) {
      errors.push(message);
    } else {
      omittedErrors += 1;
    }
  };
  const seenNames = new Map<string, number>();
  let maxCountReported = false;

  rows.forEach((row, index) => {
    const line = index + 2;
    const name = sheetCellText(row[nameCol]).normalize("NFC");
    const colorText = colorCol ? sheetCellText(row[colorCol]) : "";

    if (!name && !colorText) return;

    const nameProblem = tagNameProblem(name, (key) => seenNames.has(key));
    if (nameProblem?.kind === "empty") {
      addError(translate(msg`Row ${line}: Tag Name is required.`));
      return;
    }
    if (nameProblem?.kind === "too_long") {
      const truncatedName = name.slice(0, 60);
      addError(
        translate(msg`Row ${line}: Tag Name "${truncatedName}…" is too long.`),
      );
      return;
    }
    if (nameProblem?.kind === "duplicate") {
      const firstLine = seenNames.get(nameProblem.key) ?? line;
      addError(
        translate(
          msg`Row ${line}: Duplicate tag name "${name}" (first seen on row ${firstLine}).`,
        ),
      );
      return;
    }

    const color = normalizeColor(colorText);
    if (color === undefined) {
      addError(
        translate(
          msg`Row ${line}: Color "${colorText}" is invalid. Use a color name like "Red" or a hex code like "#FF6900".`,
        ),
      );
      return;
    }

    seenNames.set(tagNameKey(name), line);
    tags.push({ name, color });

    if (tags.length > TAG_IMPORT_LIMITS.maxCount && !maxCountReported) {
      maxCountReported = true;
      const maxTagCount = TAG_IMPORT_LIMITS.maxCount;
      addError(
        translate(msg`Maximum of ${maxTagCount} tags per import exceeded.`),
      );
    }
  });

  if (omittedErrors > 0) {
    const omittedIssues = omittedErrors;
    errors.push(
      translate(
        msg`…and ${plural(omittedIssues, { one: "# more issue", other: "# more issues" })}.`,
      ),
    );
  }

  if (tags.length === 0 && errors.length === 0) {
    errors.push(translate(msg`No tag rows found in the spreadsheet.`));
  }

  if (errors.length > 0) {
    return { tags: [], errors };
  }

  return { tags, errors: [] };
}

export type TagImportIssue = {
  /** Index of the tag in the review list, or null for a list-level issue. */
  index: number | null;
  message: string;
};

/** Mirrors the import action's checks so a bad edit never reaches the server. */
export function validateImportedTags(
  tags: readonly ImportedTag[],
  translate: MsgTr,
  maxCount: number = TAG_IMPORT_LIMITS.maxCount,
): TagImportIssue[] {
  const issues: TagImportIssue[] = [];

  if (tags.length === 0) {
    return [{ index: null, message: translate(msg`Add at least one tag.`) }];
  }
  if (tags.length > maxCount) {
    issues.push({
      index: null,
      message: translate(msg`Maximum of ${maxCount} tags per import exceeded.`),
    });
  }

  const seenNames = new Map<string, number>();
  tags.forEach((tag, index) => {
    const position = index + 1;
    const problem = tagNameProblem(tag.name, (key) => seenNames.has(key));
    if (problem?.kind === "empty") {
      issues.push({
        index,
        message: translate(msg`Tag ${position}: Tag Name is required.`),
      });
      return;
    }
    if (problem?.kind === "too_long") {
      issues.push({
        index,
        message: translate(msg`Tag ${position}: Tag Name is too long.`),
      });
      return;
    }
    if (problem?.kind === "duplicate") {
      const name = tag.name.trim();
      const firstPosition = seenNames.get(problem.key);
      if (firstPosition !== undefined) {
        issues.push({
          index,
          message: translate(
            msg`Tag ${position}: Duplicate tag name "${name}" (also tag ${firstPosition}).`,
          ),
        });
      }
      return;
    }
    seenNames.set(tagNameKey(tag.name), position);
    const color = tag.color;
    if (color != null && !TAG_COLOR_PATTERN.test(color)) {
      issues.push({
        index,
        message: translate(msg`Tag ${position}: Color "${color}" is invalid.`),
      });
    }
  });

  return issues;
}

export type TagImportTemplate = {
  sheetName: string;
  rows: Array<Record<string, string>>;
};

/* eslint-disable lingui/no-unlocalized-strings -- sample spreadsheet values, not UI copy */
const TAG_TEMPLATE_SAMPLE_ROWS: ReadonlyArray<readonly [string, string]> = [
  ["Important", "Red"],
  ["Reviewed", "Green"],
  ["Confidential", "#2B7FFF"],
  ["Follow Up", ""],
];
/* eslint-enable lingui/no-unlocalized-strings */

export function tagImportTemplate(translate: MsgTr): TagImportTemplate {
  const tagNameHeader = translate(msg`Tag Name`);
  const colorHeader = translate(msg`Color`);
  return {
    sheetName: translate(msg`Tags`),
    rows: TAG_TEMPLATE_SAMPLE_ROWS.map(([name, color]) => ({
      [tagNameHeader]: name,
      [colorHeader]: color,
    })),
  };
}
