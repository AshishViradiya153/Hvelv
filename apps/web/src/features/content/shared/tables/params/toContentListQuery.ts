import type { ContentFilter } from "@/lib/constants";
import type { ContentListQuery } from "@/lib/query/contentListQuery";

import type { ListOptions } from "./tableParams";

export type ContentListFields = Pick<
  ListOptions,
  | "contentPage"
  | "contentPerPage"
  | "contentSort"
  | "contentName"
  | "cCf"
  | "cCt"
  | "documentsUser"
  | "documentsDataRoom"
  | "documentsUploadedBy"
  | "documentsTypes"
  | "documentsViewStatus"
  | "documentsLinkStatus"
  | "documentsAgreement"
  | "documentsLibrary"
>;

type ContentListScope = {
  activeFilter?: ContentFilter | undefined;
  folderId?: string | null | undefined;
  tagIds?: string[] | undefined;
};

/** One projection from table params to the content list API query. */
export function toContentListQuery(
  listParams: ContentListFields,
  scope: ContentListScope,
): ContentListQuery {
  return {
    activeFilter: scope.activeFilter,
    folderId: scope.folderId,
    tagIds: scope.tagIds,
    page: listParams.contentPage,
    perPage: listParams.contentPerPage,
    sort: listParams.contentSort,
    name: listParams.contentName,
    cCf: listParams.cCf,
    cCt: listParams.cCt,
    ownerId: listParams.documentsUser,
    dataroom: listParams.documentsDataRoom,
    uploadedBy: listParams.documentsUploadedBy,
    types: listParams.documentsTypes,
    viewStatus: listParams.documentsViewStatus,
    linkStatus: listParams.documentsLinkStatus,
    agreement: listParams.documentsAgreement,
    library: listParams.documentsLibrary,
  };
}
