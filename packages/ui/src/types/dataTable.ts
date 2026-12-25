import type {
  CellData,
  ColumnSort,
  ReactTable,
  RowData,
  TableFeatures,
  Cell as TanstackCell,
  Column as TanstackColumn,
  ColumnDef as TanstackColumnDef,
  Header as TanstackHeader,
  Row as TanstackRow,
} from "@tanstack/react-table";

import type { TableSettings } from "../config/dataTable";
import type { AppFeatures } from "../lib/tableFeatures";

declare module "@tanstack/react-table" {
  /* eslint-disable @typescript-eslint/no-unused-vars -- generics are TanStack declaration-merging signature */
  interface TableMeta<
    in out TFeatures extends TableFeatures,
    in out TData extends RowData,
  > {
    queryKeys?: QueryKeys | undefined;
  }

  interface ColumnMeta<
    in out TFeatures extends TableFeatures,
    in out TData extends RowData,
    TValue extends CellData = CellData,
  > {
    label?: string | undefined;
    placeholder?: string | undefined;
    variant?: FilterVariant | undefined;
    options?: Option[] | undefined;
    onSearchChange?: ((query: string) => void) | undefined;
    optionsTruncatedHint?: string | undefined;
    range?: [number, number] | undefined;
    unit?: string | undefined;
    icon?: React.ComponentType<React.SVGProps<SVGSVGElement>> | undefined;
    cellClassName?: string | undefined;
    align?: "left" | "center" | "right" | undefined;
  }
  /* eslint-enable @typescript-eslint/no-unused-vars */
}

export interface QueryKeys {
  page: string;
  perPage: string;
  sort: string;
}

export interface Option {
  label: string;
  value: string;
  count?: number | undefined;
  icon?: React.ComponentType<React.SVGProps<SVGSVGElement>> | undefined;
}

export type FilterVariant = TableSettings["filterVariants"][number];

export interface ExtendedColumnSort<TData extends RowData> extends Omit<
  ColumnSort,
  "id"
> {
  id: Extract<keyof TData, string>;
}

export type ColumnDef<
  TData extends RowData,
  TValue = CellData,
> = TanstackColumnDef<AppFeatures, TData, TValue>;
export type Row<TData extends RowData> = TanstackRow<AppFeatures, TData>;
export type Table<TData extends RowData> = ReactTable<AppFeatures, TData>;
export type Column<TData extends RowData, TValue = CellData> = TanstackColumn<
  AppFeatures,
  TData,
  TValue
>;
export type Cell<TData extends RowData, TValue = CellData> = TanstackCell<
  AppFeatures,
  TData,
  TValue
>;
export type Header<TData extends RowData, TValue = CellData> = TanstackHeader<
  AppFeatures,
  TData,
  TValue
>;

export type { FlexRender } from "@tanstack/react-table";
