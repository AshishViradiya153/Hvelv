import type { RowData } from "@tanstack/react-table";

import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";
import type { Table } from "@hvelv/ui/types/dataTable";

import { Button } from "../button";
import { PopoverSelect } from "../popoverSelect";

const DEFAULT_PAGE_SIZE_OPTIONS = [10, 20, 30, 40, 50] as const;

const pageSizeTriggerClassName = "h-7 min-w-14 shrink-0 sm:h-8 sm:min-w-16";
const pageSizeInnerClassName =
  "gap-1 px-2 text-xs font-normal tabular-nums sm:px-2.5 sm:text-sm";

const paginationGridClassName =
  "grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-1 px-0.5 py-1 sm:gap-x-2 sm:px-1";

function PageSizeSelect({
  pageSize,
  pageSizeOptions,
  onPageSizeChange,
}: {
  pageSize: number;
  pageSizeOptions: readonly number[];
  onPageSizeChange: (pageSize: number) => void;
}) {
  return (
    <>
      <p className="sr-only">Rows per page</p>
      <PopoverSelect
        options={pageSizeOptions.map((size) => ({
          value: `${size}`,
          label: `${size}`,
        }))}
        value={`${pageSize}`}
        onValueChange={(value) => {
          onPageSizeChange(Number(value));
        }}
        ariaLabel="Rows per page"
        side="top"
        align="start"
        className={pageSizeTriggerClassName}
        innerClassName={pageSizeInnerClassName}
      />
    </>
  );
}

function PaginationNavButtons({
  canPrevious,
  canNext,
  onFirst,
  onPrevious,
  onNext,
  onLast,
  showLast = true,
}: {
  canPrevious: boolean;
  canNext: boolean;
  onFirst: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onLast?: (() => void) | undefined;
  showLast?: boolean | undefined;
}) {
  return (
    <div className="flex items-center justify-end gap-0.5 sm:gap-1">
      <Button
        aria-label="Go to first page"
        variant="outline"
        size="icon"
        className="hidden size-7 lg:flex lg:size-8"
        icon={<ChevronsLeft />}
        onClick={onFirst}
        disabled={!canPrevious}
      />
      <Button
        aria-label="Go to previous page"
        variant="outline"
        size="icon"
        className="size-7 touch-manipulation sm:size-8"
        icon={<ChevronLeft />}
        onClick={onPrevious}
        disabled={!canPrevious}
      />
      <Button
        aria-label="Go to next page"
        variant="outline"
        size="icon"
        className="size-7 touch-manipulation sm:size-8"
        icon={<ChevronRight />}
        onClick={onNext}
        disabled={!canNext}
      />
      {showLast && onLast ? (
        <Button
          aria-label="Go to last page"
          variant="outline"
          size="icon"
          className="hidden size-7 lg:flex lg:size-8"
          icon={<ChevronsRight />}
          onClick={onLast}
          disabled={!canNext}
        />
      ) : null}
    </div>
  );
}

export type OffsetPaginationProps = {
  readonly page: number;
  readonly pageSize: number;
  readonly hasMore: boolean;
  readonly pageSizeOptions?: readonly number[] | undefined;
  readonly onPageChange: (page: number) => void;
  readonly onPageSizeChange: (pageSize: number) => void;
  readonly className?: string | undefined;
};

export function OffsetPagination({
  page,
  pageSize,
  hasMore,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  onPageChange,
  onPageSizeChange,
  className,
}: OffsetPaginationProps) {
  const canPrevious = page > 1;
  const canNext = hasMore;

  return (
    <nav
      aria-label="Pagination"
      className={cn(paginationGridClassName, className)}
    >
      <div className="flex min-w-0 items-center justify-start gap-1 sm:gap-2">
        <PageSizeSelect
          pageSize={pageSize}
          pageSizeOptions={pageSizeOptions}
          onPageSizeChange={onPageSizeChange}
        />
      </div>

      <p
        className="text-muted-foreground shrink-0 px-0.5 text-center text-[11px] leading-none font-medium tabular-nums sm:text-sm"
        aria-live="polite"
        aria-atomic="true"
      >
        <span className="sm:hidden">
          {hasMore ? `${page}/…` : `${page}/${page}`}
        </span>
        <span className="hidden whitespace-nowrap sm:inline">
          {hasMore ? `Page ${page}` : `Page ${page} of ${page}`}
        </span>
      </p>

      <PaginationNavButtons
        canPrevious={canPrevious}
        canNext={canNext}
        onFirst={() => onPageChange(1)}
        onPrevious={() => onPageChange(page - 1)}
        onNext={() => onPageChange(page + 1)}
        showLast={false}
      />
    </nav>
  );
}

interface TablePaginationProps<
  TData extends RowData,
> extends React.ComponentProps<"nav"> {
  readonly table: Table<TData>;
  readonly pageSizeOptions?: number[] | undefined;
  readonly showLastPage?: boolean | undefined;
}

export function TablePagination<TData extends RowData>({
  table,
  pageSizeOptions = [...DEFAULT_PAGE_SIZE_OPTIONS],
  showLastPage = true,
  className,
  ...props
}: TablePaginationProps<TData>) {
  const selectedCount = table.getFilteredSelectedRowModel().rows.length;
  const totalCount = table.getFilteredRowModel().rows.length;
  const pageIndex = table.state.pagination.pageIndex;
  const pageCount = table.getPageCount();
  const pageSize = table.state.pagination.pageSize;
  // The URL page can exceed the served range (server clamps deep pages at its
  // offset wall, or rows were deleted/filtered away): never render "Page 9 of 3".
  const displayPage = Math.min(pageIndex + 1, Math.max(1, pageCount));
  const selectionTitle =
    selectedCount > 0
      ? `${selectedCount} of ${totalCount} row(s) selected.`
      : undefined;

  return (
    <nav
      aria-label="Table pagination"
      className={cn(paginationGridClassName, className)}
      {...props}
    >
      <div className="flex min-w-0 items-center justify-start gap-1 sm:gap-2">
        {selectedCount > 0 ? (
          <p
            className="text-muted-foreground max-w-14 shrink truncate text-[11px] leading-none font-medium tabular-nums sm:max-w-none sm:text-sm"
            title={selectionTitle}
          >
            <span className="sm:hidden">
              {selectedCount}/{totalCount}
            </span>
            <span className="hidden whitespace-nowrap sm:inline">
              {selectedCount} of {totalCount} row(s) selected.
            </span>
          </p>
        ) : null}

        <PageSizeSelect
          pageSize={pageSize}
          pageSizeOptions={pageSizeOptions}
          onPageSizeChange={(size) => table.setPageSize(size)}
        />
      </div>

      <p
        className="text-muted-foreground shrink-0 px-0.5 text-center text-[11px] leading-none font-medium tabular-nums sm:text-sm"
        aria-live="polite"
        aria-atomic="true"
      >
        <span className="sm:hidden">
          {displayPage}/{pageCount}
        </span>
        <span className="hidden whitespace-nowrap sm:inline">
          Page {displayPage} of {pageCount}
        </span>
      </p>

      <PaginationNavButtons
        canPrevious={table.getCanPreviousPage()}
        canNext={table.getCanNextPage()}
        onFirst={() => table.setPageIndex(0)}
        onPrevious={() => table.previousPage()}
        onNext={() => table.nextPage()}
        onLast={() => table.setPageIndex(pageCount - 1)}
        showLast={showLastPage}
      />
    </nav>
  );
}
