import type { ContentStatus } from "@hvelv/db";

interface ContentOrganizationContext {
  type: "organization";
  organizationSlug: string;
  organizationId: string;
  activeFilter?: ContentFilter | undefined;
}

interface DataroomContext {
  type: "dataroom";
  dataroomId: string;
  organizationSlug: string;
  organizationId: string;
}

export type ContentCtx = ContentOrganizationContext | DataroomContext;

export type ContentFilter = "organization" | "deleted";
const CONTENT_FILTERS = ["deleted"] as const;
export type RouteFilter = (typeof CONTENT_FILTERS)[number];
export function isValidContentFilter(value: string): value is RouteFilter {
  return CONTENT_FILTERS.includes(value as RouteFilter);
}

export type FolderDbStatus = ContentStatus;

export function isDeletedContentSearchParam(
  value: string | null | undefined,
): boolean {
  return value === "deleted";
}

export function folderDbStatusFromActive(param: string | null): FolderDbStatus {
  return isDeletedContentSearchParam(param) ? "trashed" : "active";
}

export function folderDbStatusFromFilter(
  activeFilter: ContentFilter | undefined,
): FolderDbStatus {
  return activeFilter === "deleted" ? "trashed" : "active";
}

/** Content types that support JSON `tags` assignment via tag actions. */
export const ASSIGNABLE_TYPES = [
  "document",
  "folder",
  "dataroomFolder",
  "dataroomDocument",
  "dataroom",
  "link",
  "viewer",
  "group",
] as const;

export type AssignableType = (typeof ASSIGNABLE_TYPES)[number];

/** Documents past this page count cannot be processed for in-browser viewing. */
export const MAX_PAGES_LIMIT = 1000;

export function pageLimitExceededMsg(fileName: string): string {
  return `${fileName} exceeds the maximum page limit of ${MAX_PAGES_LIMIT} pages. Please contact us for assistance.`;
}

export function multiFilesPageLimitMsg(fileCount: number): string {
  return `${fileCount} file${fileCount > 1 ? "s" : ""} exceed the maximum page limit of ${MAX_PAGES_LIMIT} pages. Please contact us for assistance.`;
}

export function docPageLimitMsg(): string {
  return `Document exceeds the maximum page limit of ${MAX_PAGES_LIMIT} pages. Please contact us for assistance.`;
}
