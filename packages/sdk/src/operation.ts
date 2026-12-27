import type { UnwrapEnvelope } from "./envelope.js";
import type { ApiOperationId } from "./generated/manifest.js";
import type { operations } from "./generated/schema.js";
import type {
  CursorPage,
  CursorPageResponse,
  PageQuery,
} from "./pagination.js";

export type OperationId = ApiOperationId;

export type OperationPathParams<Id extends OperationId> =
  operations[Id] extends { parameters: { path: infer Path } }
    ? Path extends object
      ? Path
      : never
    : never;

export type OperationQuery<Id extends OperationId> = operations[Id] extends {
  parameters: { query?: infer Query };
}
  ? NonNullable<Query>
  : never;

export type OperationBody<Id extends OperationId> =
  operations[Id]["requestBody"] extends infer RequestBody
    ? RequestBody extends {
        content: { "application/json": infer Body };
      }
      ? Body
      : never
    : never;

type PrimitiveStatus = string | number;

type SuccessStatus<Id extends OperationId> = {
  [Status in keyof operations[Id]["responses"]]: Status extends PrimitiveStatus
    ? `${Status}` extends `2${string}`
      ? Status
      : never
    : never;
}[keyof operations[Id]["responses"]];

type ResponseContent<Response> = Response extends { content: infer Content }
  ? Content
  : never;

type JsonContent<Response> = Response extends {
  content: { "application/json": infer Json };
}
  ? Json
  : never;

type SuccessPayload<
  Status extends PrimitiveStatus,
  Response,
> = `${Status}` extends "204" | "205"
  ? void
  : [JsonContent<Response>] extends [never]
    ? [ResponseContent<Response>] extends [never]
      ? unknown
      : Uint8Array
    : JsonContent<Response>;

export type OperationSuccess<Id extends OperationId> = Id extends unknown
  ? [SuccessStatus<Id>] extends [never]
    ? unknown
    : SuccessStatus<Id> extends infer Status
      ? Status extends PrimitiveStatus
        ? Status extends keyof operations[Id]["responses"]
          ? SuccessPayload<Status, operations[Id]["responses"][Status]>
          : never
        : never
      : never
  : never;

export type OperationResult<Id extends OperationId> = UnwrapEnvelope<
  OperationSuccess<Id>
>;

/** A detail response projected by `?fields=`; every top-level key may be absent. */
export type SparseResult<T> = T extends readonly unknown[]
  ? T
  : T extends object
    ? Partial<T>
    : T;

/** Response shape for export endpoints that switch on the `format` query. */
export type FileExportResult<
  Format extends string,
  Json = unknown,
> = Format extends "csv"
  ? string
  : Format extends "xlsx"
    ? Uint8Array
    : Format extends "json"
      ? Json
      : unknown;

export type OperationListQuery<Id extends OperationId> =
  OperationQuery<Id> extends never ? never : Omit<OperationQuery<Id>, "fields">;

export type OperationListAllQuery<Id extends OperationId> =
  OperationQuery<Id> extends infer Query
    ? Query extends PageQuery
      ? Omit<
          Query,
          "cursor" | "before" | "starting_after" | "ending_before" | "fields"
        >
      : Query
    : never;

export type OperationPage<Id extends OperationId> = Extract<
  OperationSuccess<Id>,
  CursorPageResponse<unknown>
>;

export type OperationListItem<Id extends OperationId> = [
  OperationPage<Id>,
] extends [never]
  ? never
  : OperationPage<Id> extends { data: (infer Item)[] }
    ? Item
    : never;

export type OperationPageHandle<Id extends OperationId> = [
  OperationPage<Id>,
] extends [never]
  ? never
  : OperationPage<Id> extends CursorPageResponse<infer Item>
    ? CursorPage<Item, OperationPage<Id>>
    : never;

export type SparsePage<Page extends CursorPageResponse<unknown>, Item> = Omit<
  Page,
  "data" | "pageInfo" | "totalCount"
> & {
  data: SparseResult<Item>[];
  pageInfo: NonNullable<Page["pageInfo"]>;
  totalCount?: NonNullable<Page["totalCount"]>;
};

export type ProjectedItem<Id extends OperationId> = SparseResult<
  OperationListItem<Id>
>;

export type ProjectedPage<Id extends OperationId> = [
  OperationPage<Id>,
] extends [never]
  ? never
  : SparsePage<OperationPage<Id>, OperationListItem<Id>>;

export type ProjectedPageHandle<Id extends OperationId> = [
  OperationPage<Id>,
] extends [never]
  ? never
  : CursorPage<
      SparseResult<OperationListItem<Id>>,
      SparsePage<OperationPage<Id>, OperationListItem<Id>>
    >;
