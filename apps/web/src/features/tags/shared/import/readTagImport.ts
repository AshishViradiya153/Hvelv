import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import {
  parseTagImportRows,
  TAG_IMPORT_LIMITS,
  tagImportTemplate,
  type TagImport,
} from "@/features/tags/shared/import/tagImport.ts";
import {
  downloadSheetTemplate,
  readFirstSheet,
} from "@/lib/utils/file/sheets/readSheet";

export async function parseTagImportFile(
  file: File,
  translate: MsgTr,
): Promise<TagImport> {
  const read = await readFirstSheet(file, {
    maxRows: TAG_IMPORT_LIMITS.maxRows,
    translate,
  });
  if (!read.ok) return { tags: [], errors: [read.error] };
  return parseTagImportRows(read.rows, translate);
}

export async function downloadTagImportTemplate(
  translate: MsgTr,
): Promise<void> {
  const template = tagImportTemplate(translate);
  await downloadSheetTemplate({
    rows: template.rows,
    sheetName: template.sheetName,
    fileName: "tags-template.xlsx",
  });
}
