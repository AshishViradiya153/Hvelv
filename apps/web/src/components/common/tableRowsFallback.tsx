"use client";

import { TableRowsSkeleton } from "@hvelv/ui/components/dataTable/dtSkeleton";
import { Table, TableBody } from "@hvelv/ui/components/table";
import { cn } from "@hvelv/ui/lib/utils";

/** Row-only Suspense fallback; static UI must stay mounted outside. */
export function TableRowsFallback({
  columnCount,
  rowCount = 4,
  className,
}: {
  columnCount: number;
  rowCount?: number | undefined;
  className?: string | undefined;
}) {
  return (
    <div className={cn("w-full overflow-hidden rounded-lg border", className)}>
      <Table>
        <TableBody aria-busy="true">
          <TableRowsSkeleton columnCount={columnCount} rowCount={rowCount} />
        </TableBody>
      </Table>
    </div>
  );
}
