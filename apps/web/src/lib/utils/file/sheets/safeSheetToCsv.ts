import "server-only";

import * as XLSX from "xlsx";

import { escapeCsvFormula } from "@hvelv/shared/lib/csv";

/** `sheet_to_csv` with formula injection neutralized (cells hold uploaded names). */
export function safeSheetToCsv(sheet: XLSX.WorkSheet): string {
  for (const [address, cell] of Object.entries(sheet)) {
    if (address.startsWith("!")) continue;
    const value = (cell as XLSX.CellObject).v;
    if (typeof value === "string") {
      (cell as XLSX.CellObject).v = escapeCsvFormula(value);
    }
  }
  // BOM: Excel otherwise reads UTF-8 as ANSI and garbles non-ASCII names.
  return `\uFEFF${XLSX.utils.sheet_to_csv(sheet)}`;
}
