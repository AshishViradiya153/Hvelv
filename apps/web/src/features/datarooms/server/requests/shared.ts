import "server-only";

import {
  type RequestStatus,
  type ViewerLink,
} from "@/features/datarooms/schemas/requests";

export type SupersedeScope =
  { kind: "all" } | ({ kind: "viewerLink" } & ViewerLink);

export type LockedEntry = {
  id: string;
  requestStatus: RequestStatus | null;
  organizationId: string;
};
