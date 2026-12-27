import "server-only";

import type { LinkAudienceType } from "@hvelv/db/enums";

export type SsrLinkRow = {
  id: string;
  name: string | null;
  linkType: string;
  documentId: string | null;
  dataRoomId: string | null;
  organizationId: string | null;
  enableNotification: boolean | null;
  emailProtected: boolean | null;
  emailAuthenticated: boolean | null;
  password: string | null;
  allowList: string[] | null;
  denyList: string[] | null;
  enableAllowList: boolean | null;
  enableDenyList: boolean | null;
  audienceType: LinkAudienceType | null;
  groupId: string | null;
  groupAllowForEveryone: boolean | null;
  enableAgreement: boolean | null;
  agreementDocumentId: string | null;
  agreementDocumentVersionId: string | null;
  allowDownload: boolean | null;
  enableSearch: boolean | null;
  enableScreenshotProtection: boolean | null;
  enableScreenFencing: boolean | null;
  enableWatermark: boolean | null;
  pauseWhenMuted: boolean | null;
  disablePlaybackSpeedChange: boolean | null;
  disableFastForward: boolean | null;
  CustomFields: Array<{
    type: string;
    identifier: string;
    label: string;
    placeholder: string | null;
    required: boolean | null;
    options: string[] | null;
  }>;
  Organization: {
    metadata: string | null;
    slug: string;
    name: string;
  } | null;
};
