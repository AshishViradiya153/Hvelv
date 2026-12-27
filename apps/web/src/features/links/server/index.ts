import "server-only";

export { duplicateLinkCore, type ClonePermissionRow } from "./core/linkCrud";
export { findLink } from "./links.service";
export { revalidateOrgLinkData } from "./status/cacheTags";

export { revalidateLinks } from "./status/cacheTags";

export { createLinkV1 } from "./api-v1/create";
export { deleteLinkV1 } from "./api-v1/delete";
export { getLinkV1 } from "./api-v1/detail";
export { listLinksV1 } from "./api-v1/list";
export { toLink } from "./api-v1/schema";
export { updateLinkV1 } from "./api-v1/update";

export * as links from "./links.service";
