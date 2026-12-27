import "server-only";

import type { ViewerSessionLink } from "@/features/viewer/server/session/resolveSession";
import { isCollectSessionReady } from "@/features/viewer/shared/session/match.ts";

export type UploadVisitor = {
  email: string | null;
  viewerId: string | null;
  viewId: string | null;
};

export type UploadLink = ViewerSessionLink & {
  id: string;
  organizationId: string;
  linkType: "FILE_REQUEST_LINK" | "DATAROOM_LINK";
};

export function canCollectUpload(visitor: UploadVisitor): boolean {
  return isCollectSessionReady(visitor) && Boolean(visitor.viewerId?.trim());
}
