import type { Table } from "@hvelv/ui/types/dataTable";

import type { Invitation } from "@/features/sharing";

export function getValidSelectedRows(
  table: Table<Invitation>,
  filterExpired: boolean,
): Invitation[] {
  const selected: Invitation[] = [];
  for (const row of table.getFilteredSelectedRowModel().rows) {
    const invitation = row.original;
    if (!filterExpired || invitation.expiresAt >= new Date()) {
      selected.push(invitation);
    }
  }
  return selected;
}
