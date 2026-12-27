import { Skeleton } from "../skeleton";
import { TableCell, TableRow } from "../table";

export interface TableRowsSkeletonProps {
  readonly columnCount: number;
  readonly rowCount?: number | undefined;
}

export function TableRowsSkeleton({
  columnCount,
  rowCount = 10,
}: TableRowsSkeletonProps) {
  return (
    <>
      {Array.from({ length: rowCount }).map((_, i) => (
        <TableRow
          key={`skeleton-row-${i}`}
          className="hover:bg-transparent"
          aria-hidden="true"
        >
          {Array.from({ length: columnCount }).map((_, j) => (
            <TableCell key={`skeleton-col-${j}`}>
              <Skeleton className="h-6 w-full" />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  );
}
