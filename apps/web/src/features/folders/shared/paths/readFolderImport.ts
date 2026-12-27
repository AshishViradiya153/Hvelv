import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import {
  importTemplate,
  parseImportRows,
  type Import,
} from "@/features/folders/shared/paths/folderImport.ts";
import { IMPORT_LIMITS } from "@/features/folders/shared/paths/folderStructure.ts";
import {
  downloadSheetTemplate,
  readFirstSheet,
  SHEET_IMPORT_MAX_ROWS,
} from "@/lib/utils/file/sheets/readSheet";

export async function parseImportFile(
  file: File,
  translate: MsgTr,
): Promise<Import> {
  const read = await readFirstSheet(file, {
    maxRows: SHEET_IMPORT_MAX_ROWS,
    translate,
  });
  if (!read.ok) {
    return {
      structure: { name: "root", children: [] },
      warnings: [],
      errors: [read.error],
    };
  }
  return parseImportRows(read.rows, { limits: IMPORT_LIMITS }, translate);
}

export async function downloadImportTemplate(translate: MsgTr): Promise<void> {
  const template = importTemplate(translate);
  await downloadSheetTemplate({
    rows: template.rows,
    sheetName: template.sheetName,
    fileName: "folder-structure-template.xlsx",
  });
}
