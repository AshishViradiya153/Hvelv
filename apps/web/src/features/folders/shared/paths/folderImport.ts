import { msg } from "@lingui/core/macro";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { MAX_TREE_DEPTH } from "@hvelv/shared/lib/treeDepth";

import {
  IMPORT_LIMITS,
  normalizeFolderStructure,
  validateFolderTree,
  wrapFoldersAsRoot,
  type FolderLimits,
  type FolderNode,
} from "@/features/folders/shared/paths/folderStructure.ts";
import { findSheetColumn, sheetCellText } from "@/lib/utils/file/sheets/rows";

type ImportFormat = "index" | "path" | "export";

export type Import = {
  structure: FolderNode;
  warnings: string[];
  errors: string[];
};

type SheetRow = Record<string, unknown>;

type ParseOut = {
  structure: FolderNode;
  warnings: string[];
  errors: string[];
};

type IndexRow = {
  line: number;
  index: string;
  parts: number[];
  name: string;
  section: string;
};
type PathRow = { line: number; segments: string[]; section: string };

/** Server tree walks cap at 64; reject deeper indexes/paths at parse time
 *  instead of building a tree the review UI then renders recursively. */
const MAX_IMPORT_DEPTH = MAX_TREE_DEPTH;

function parseIndex(index: string): number[] | null {
  const trimmed = index.trim();
  if (!trimmed || !/^\d+(\.\d+)*$/.test(trimmed)) return null;
  const parts = trimmed.split(".").map(Number);
  return parts.length > MAX_IMPORT_DEPTH ? null : parts;
}

function cmpIndex(a: number[], b: number[]): number {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const left = a[i] ?? -1;
    const right = b[i] ?? -1;
    if (left !== right) return left - right;
  }
  return a.length - b.length;
}

function parentKey(parts: number[]): string | null {
  if (parts.length <= 1) return null;
  return parts.slice(0, -1).join(".");
}

function pathParts(path: string): string[] {
  return path
    .replace(/\\/g, "/")
    .split("/")
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== ".");
}

/** Sections are declared on top-level rows; nested rows must match their root. */
function sectionOfBranch(
  rowSection: string,
  branchSection: string | undefined,
  line: number,
  translate: MsgTr,
  errors: string[],
): string {
  const declared = rowSection.trim();
  const inherited = branchSection?.trim() ?? "";
  if (declared && declared.toLowerCase() !== inherited.toLowerCase()) {
    const sectionNameLabel = declared;
    errors.push(
      translate(
        msg`Row ${line}: Section "${sectionNameLabel}" must match the top-level section of its branch.`,
      ),
    );
  }
  return inherited || declared;
}

/** Preserves sheet order: unsectioned roots and sections appear in first-seen order. */
function orderedRoots(
  roots: Array<{ node: FolderNode; section: string }>,
): FolderNode[] {
  const out: FolderNode[] = [];
  const sections = new Map<string, FolderNode>();

  for (const { node, section } of roots) {
    const key = section.trim().toLowerCase();
    if (!key) {
      out.push(node);
      continue;
    }
    let sectionNode = sections.get(key);
    if (!sectionNode) {
      sectionNode = { name: section.trim(), kind: "section", children: [] };
      sections.set(key, sectionNode);
      out.push(sectionNode);
    }
    sectionNode.children?.push(node);
  }

  return out;
}

const childIndexByParent = new WeakMap<FolderNode, Map<string, FolderNode>>();

function ensureChild(parent: FolderNode, name: string): FolderNode {
  if (!parent.children) parent.children = [];
  let index = childIndexByParent.get(parent);
  if (!index) {
    index = new Map(
      parent.children.map((child) => [child.name.trim().toLowerCase(), child]),
    );
    childIndexByParent.set(parent, index);
  }
  const key = name.trim().toLowerCase();
  const existing = index.get(key);
  if (existing) return existing;
  const created: FolderNode = { name };
  parent.children.push(created);
  index.set(key, created);
  return created;
}

function treeFromPaths(rows: PathRow[], translate: MsgTr): ParseOut {
  const errors: string[] = [];
  const branchSectionByRoot = new Map<string, string>();
  const topNodes = new Map<string, FolderNode>();
  const roots: Array<{ node: FolderNode; section: string }> = [];

  for (const row of rows) {
    const rootName = row.segments[0] ?? "";
    const rootKey = rootName.trim().toLowerCase();
    const section = branchSectionByRoot.has(rootKey)
      ? sectionOfBranch(
          row.section,
          branchSectionByRoot.get(rootKey),
          row.line,
          translate,
          errors,
        )
      : row.section.trim();
    branchSectionByRoot.set(rootKey, section);
    let cur = topNodes.get(rootKey);
    if (!cur) {
      cur = { name: rootName, children: [] };
      topNodes.set(rootKey, cur);
      roots.push({ node: cur, section });
    }
    for (const segment of row.segments.slice(1)) {
      cur = ensureChild(cur, segment);
    }
  }

  return {
    structure: wrapFoldersAsRoot(orderedRoots(roots)),
    warnings: [],
    errors,
  };
}

function treeFromIndex(rows: IndexRow[], translate: MsgTr): ParseOut {
  const warnings: string[] = [];
  const errors: string[] = [];
  const sorted = rows.toSorted((a, b) => cmpIndex(a.parts, b.parts));
  const byIndex = new Map<string, FolderNode>();
  const branchSectionByRoot = new Map<string, string>();
  const roots: Array<{ node: FolderNode; section: string }> = [];

  for (const row of sorted) {
    const rootKey = String(row.parts[0] ?? "");
    const isRoot = row.parts.length === 1;
    const section = isRoot
      ? row.section.trim()
      : sectionOfBranch(
          row.section,
          branchSectionByRoot.get(rootKey),
          row.line,
          translate,
          errors,
        );
    if (isRoot) branchSectionByRoot.set(rootKey, section);

    const node: FolderNode = { name: row.name, children: [] };
    const key = row.parts.join(".");
    byIndex.set(key, node);

    const parent = parentKey(row.parts);
    if (!parent) {
      roots.push({ node, section });
      continue;
    }

    const parentNode = byIndex.get(parent);
    if (!parentNode) {
      const rowIndex = row.index;
      const parentIndex = parent;
      warnings.push(
        translate(
          msg`Index ${rowIndex} has no parent index ${parentIndex}; attaching at root.`,
        ),
      );
      roots.push({ node, section });
      continue;
    }

    if (!parentNode.children) parentNode.children = [];
    parentNode.children.push(node);
  }

  return {
    structure: wrapFoldersAsRoot(orderedRoots(roots)),
    warnings,
    errors,
  };
}

/* eslint-disable lingui/no-unlocalized-strings -- header match keys */
const INDEX_CANDIDATES = ["index", "index number", "no", "#"];
const NAME_CANDIDATES = ["folder name", "folder", "name", "title"];
const TYPE_CANDIDATES = ["type"];
const PATH_CANDIDATES = ["path", "folder path", "full path"];
const SECTION_CANDIDATES = ["section", "section name"];
// Canonical template headers: a template downloaded in one locale must parse
// back in every other (localized headers stay accepted for older downloads).
const TEMPLATE_INDEX_HEADER = "Index";
const TEMPLATE_FOLDER_NAME_HEADER = "Folder Name";
const TEMPLATE_SECTION_HEADER = "Section";
/* eslint-enable lingui/no-unlocalized-strings */

/** English match keys plus this locale's template headers, so localized templates parse back. */
function importHeaderCandidates(translate: MsgTr) {
  return {
    index: [...INDEX_CANDIDATES, translate(msg`Index`)],
    name: [...NAME_CANDIDATES, translate(msg`Folder Name`)],
    type: [...TYPE_CANDIDATES, translate(msg`Type`)],
    path: [...PATH_CANDIDATES, translate(msg`Path`)],
    section: [...SECTION_CANDIDATES, translate(msg`Section`)],
  };
}

function detectFormat(
  headers: string[],
  translate: MsgTr,
): ImportFormat | null {
  const candidates = importHeaderCandidates(translate);
  const indexCol = findSheetColumn(headers, candidates.index);
  const nameCol = findSheetColumn(headers, candidates.name);
  const typeCol = findSheetColumn(headers, candidates.type);
  const pathCol = findSheetColumn(headers, candidates.path);

  if (indexCol && nameCol) return "index";
  if (typeCol && pathCol && nameCol) return "export";
  if (pathCol) return "path";
  return null;
}

function parseIndexRows(
  rows: SheetRow[],
  headers: string[],
  translate: MsgTr,
): ParseOut {
  const errors: string[] = [];
  const candidates = importHeaderCandidates(translate);
  const indexCol = findSheetColumn(headers, candidates.index);
  const nameCol = findSheetColumn(headers, candidates.name);
  const sectionCol = findSheetColumn(headers, candidates.section);

  if (!indexCol || !nameCol) {
    return {
      structure: wrapFoldersAsRoot([]),
      warnings: [],
      errors: [
        translate(msg`Index template requires Index and Folder Name columns.`),
      ],
    };
  }

  const parsed: IndexRow[] = [];
  const seen = new Set<string>();

  rows.forEach((row, i) => {
    const line = i + 2;
    const index = sheetCellText(row[indexCol]);
    const name = sheetCellText(row[nameCol]);
    const section = sectionCol ? sheetCellText(row[sectionCol]) : "";
    if (!index && !name && !section) return;

    if (!index || !name) {
      errors.push(
        translate(msg`Row ${line}: both Index and Folder Name are required.`),
      );
      return;
    }

    const parts = parseIndex(index);
    if (!parts) {
      errors.push(
        translate(
          msg`Row ${line}: Index "${index}" must look like 1, 1.1, or 1.1.1.`,
        ),
      );
      return;
    }

    const key = parts.join(".");
    if (seen.has(key)) {
      errors.push(translate(msg`Row ${line}: duplicate Index "${index}".`));
      return;
    }
    seen.add(key);
    parsed.push({ line, index, parts, name, section });
  });

  if (parsed.length === 0 && errors.length === 0) {
    errors.push(translate(msg`No folder rows found in the spreadsheet.`));
  }

  if (errors.length > 0) {
    return { structure: wrapFoldersAsRoot([]), warnings: [], errors };
  }

  return treeFromIndex(parsed, translate);
}

function parseExportRows(
  rows: SheetRow[],
  headers: string[],
  translate: MsgTr,
): ParseOut {
  const errors: string[] = [];
  const warnings: string[] = [];
  const candidates = importHeaderCandidates(translate);
  const typeCol = findSheetColumn(headers, candidates.type);
  const pathCol = findSheetColumn(headers, candidates.path);
  const nameCol = findSheetColumn(headers, candidates.name);

  if (!typeCol || !pathCol || !nameCol) {
    return {
      structure: wrapFoldersAsRoot([]),
      warnings: [],
      errors: [
        translate(msg`Export format requires Type, Path, and Name columns.`),
      ],
    };
  }

  type ExportRow = { pathKey: string; name: string; depth: number };
  const folders: ExportRow[] = [];

  rows.forEach((row, i) => {
    const line = i + 2;
    const type = sheetCellText(row[typeCol]).toLowerCase();
    if (!type || type === "file" || type === "root folder") return;
    if (type !== "folder") {
      warnings.push(translate(msg`Row ${line}: skipped Type "${type}".`));
      return;
    }

    const name = sheetCellText(row[nameCol]);
    const rawPath = sheetCellText(row[pathCol]);
    if (!name) {
      errors.push(translate(msg`Row ${line}: Folder Name is required.`));
      return;
    }

    const segments = pathParts(rawPath);
    if (segments.length === 0) {
      errors.push(translate(msg`Row ${line}: Path is required for folders.`));
      return;
    }
    if (segments.length > MAX_IMPORT_DEPTH) {
      errors.push(
        translate(
          msg`Row ${line}: Path exceeds the maximum folder depth of ${MAX_IMPORT_DEPTH}.`,
        ),
      );
      return;
    }

    folders.push({
      pathKey: `/${segments.join("/")}`.toLowerCase(),
      name,
      depth: segments.length,
    });
  });

  if (folders.length === 0 && errors.length === 0) {
    errors.push(translate(msg`No folder rows found (Type = Folder).`));
  }

  if (errors.length > 0) {
    return { structure: wrapFoldersAsRoot([]), warnings, errors };
  }

  const sorted = folders.toSorted((a, b) => {
    if (a.depth !== b.depth) return a.depth - b.depth;
    return a.pathKey.localeCompare(b.pathKey);
  });

  const byPath = new Map<string, FolderNode>();
  const roots: FolderNode[] = [];

  for (const row of sorted) {
    const node: FolderNode = { name: row.name, children: [] };
    byPath.set(row.pathKey, node);

    const parent =
      row.depth <= 1
        ? null
        : row.pathKey.split("/").slice(0, -1).join("/") || null;

    if (!parent) {
      roots.push(node);
      continue;
    }

    const parentNode = byPath.get(parent);
    if (!parentNode) {
      const folderNameLabel = row.name;
      const parentPath = parent;
      warnings.push(
        translate(
          msg`Folder "${folderNameLabel}" is missing parent path ${parentPath}; attaching at root.`,
        ),
      );
      roots.push(node);
      continue;
    }

    if (!parentNode.children) parentNode.children = [];
    parentNode.children.push(node);
  }

  return { structure: wrapFoldersAsRoot(roots), warnings, errors };
}

function parsePathRows(
  rows: SheetRow[],
  headers: string[],
  translate: MsgTr,
): ParseOut {
  const errors: string[] = [];
  const candidates = importHeaderCandidates(translate);
  const pathCol = findSheetColumn(headers, candidates.path);
  const nameCol = findSheetColumn(headers, candidates.name);
  const sectionCol = findSheetColumn(headers, candidates.section);

  if (!pathCol) {
    return {
      structure: wrapFoldersAsRoot([]),
      warnings: [],
      errors: [translate(msg`Path template requires a Path column.`)],
    };
  }

  const parsed: PathRow[] = [];

  rows.forEach((row, i) => {
    const line = i + 2;
    const rawPath = sheetCellText(row[pathCol]);
    const name = nameCol ? sheetCellText(row[nameCol]) : "";
    const section = sectionCol ? sheetCellText(row[sectionCol]) : "";
    if (!rawPath && !name && !section) return;

    let segments = pathParts(rawPath);
    if (name) {
      const last = segments[segments.length - 1];
      if (!(last && last.toLowerCase() === name.toLowerCase())) {
        segments = [...segments, name];
      }
    }

    if (segments.length === 0) {
      errors.push(translate(msg`Row ${line}: Path is required.`));
      return;
    }
    if (segments.length > MAX_IMPORT_DEPTH) {
      errors.push(
        translate(
          msg`Row ${line}: Path exceeds the maximum folder depth of ${MAX_IMPORT_DEPTH}.`,
        ),
      );
      return;
    }

    parsed.push({ line, segments, section });
  });

  if (parsed.length === 0 && errors.length === 0) {
    errors.push(translate(msg`No folder paths found in the spreadsheet.`));
  }

  if (errors.length > 0) {
    return { structure: wrapFoldersAsRoot([]), warnings: [], errors };
  }

  const built = treeFromPaths(parsed, translate);
  return {
    structure: built.structure,
    warnings: built.warnings,
    errors: built.errors,
  };
}

export function parseImportRows(
  rows: SheetRow[],
  options: { limits?: FolderLimits | undefined } | undefined,
  translate: MsgTr,
): Import {
  const limits = options?.limits ?? IMPORT_LIMITS;
  const empty: Import = {
    structure: wrapFoldersAsRoot([]),
    warnings: [],
    errors: [translate(msg`Spreadsheet is empty.`)],
  };

  if (!rows.length) return empty;

  const headers = Object.keys(rows[0] ?? {});
  if (headers.length === 0) return empty;

  const format = detectFormat(headers, translate);
  if (!format) {
    return {
      ...empty,
      errors: [
        translate(
          msg`Unrecognized columns. Use Index + Folder Name, a Path column, or a dataroom index export.`,
        ),
      ],
    };
  }

  const parsed =
    format === "index"
      ? parseIndexRows(rows, headers, translate)
      : format === "export"
        ? parseExportRows(rows, headers, translate)
        : parsePathRows(rows, headers, translate);

  if (parsed.errors.length > 0) {
    return {
      structure: wrapFoldersAsRoot([]),
      warnings: parsed.warnings,
      errors: parsed.errors,
    };
  }

  const structure = normalizeFolderStructure(parsed.structure);
  const validation = validateFolderTree(structure, translate, limits);

  return {
    structure,
    warnings: parsed.warnings,
    errors: validation.errors,
  };
}

type ImportTemplate = {
  sheetName: string;
  rows: Array<Record<string, string | number>>;
};

/* eslint-disable lingui/no-unlocalized-strings -- sample spreadsheet values, not UI copy */
const IMPORT_TEMPLATE_SAMPLE_ROWS: ReadonlyArray<
  readonly [string, string, string]
> = [
  ["1", "", "Welcome & Overview"],
  ["2", "Corporate", "Charter & Formation"],
  ["2.1", "Corporate", "Certificate of Incorporation"],
  ["2.2", "Corporate", "Bylaws"],
  ["3", "Corporate", "Board & Governance"],
  ["3.1", "Corporate", "Board Minutes"],
  ["4", "Financials", "Audited Financial Statements"],
  ["4.1", "Financials", "2024"],
  ["4.2", "Financials", "2025"],
  ["5", "Financials", "Financial Model"],
  ["6", "Material Contracts", "Customer Agreements"],
  ["6.1", "Material Contracts", "Enterprise Customers"],
  ["7", "Material Contracts", "Vendor Agreements"],
];
/* eslint-enable lingui/no-unlocalized-strings */

export function importTemplate(translate: MsgTr): ImportTemplate {
  return {
    sheetName: translate(msg`Folder Structure`),
    rows: IMPORT_TEMPLATE_SAMPLE_ROWS.map(([index, section, folderName]) => ({
      [TEMPLATE_INDEX_HEADER]: index,
      [TEMPLATE_SECTION_HEADER]: section,
      [TEMPLATE_FOLDER_NAME_HEADER]: folderName,
    })),
  };
}
