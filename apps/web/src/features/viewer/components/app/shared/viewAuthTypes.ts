import type { DataroomPreview } from "@/features/datarooms/server";
import type { LinkContext } from "@/lib/actions/linkData";

import type { DocumentViewPayload } from "./viewTypes";

export interface ViewAuthPageProps {
  link: LinkContext["link"];
  organizationName?: string | null | undefined;
  searchParams: { [key: string]: string | string[] | undefined };
  onViewDataReady: (
    view:
      | DocumentViewPayload
      | {
          viewId?: string | undefined;
          viewerId?: string | null | undefined;
          previewData?: DataroomPreview | undefined;
        },
  ) => void;
  userId?: string | null | undefined;
  userEmail?: string | null | undefined;
  documentId?: string | undefined;
  dataRoomId?: string | undefined;
  dataroomSession?: LinkContext["dataroomSession"] | undefined;
  collectSession?: LinkContext["collectSession"] | undefined;
  inviteEmailLocked?: boolean | undefined;
  inviteNameLocked?: boolean | undefined;
}

export interface ViewAuthValues {
  email: string;
  password: string;
  firstName: string;
}
