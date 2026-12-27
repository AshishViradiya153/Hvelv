import "server-only";

export interface Link {
  id: string;
  name: string | null;
  description: string | null;
  key: string | null;
  domainId: string | null;
  domain: {
    slug: string;
  } | null;
  linkType: string;
  expiresAt: Date | null;
  emailProtected: boolean;
  emailAuthenticated: boolean;
  allowDownload: boolean | null;
  hasPassword: boolean;
  enableScreenshotProtection: boolean | null;
  enableScreenFencing: boolean | null;
  enableWatermark: boolean | null;
  enableAgreement: boolean | null;
  enableEmbed: boolean;
  isActive: boolean;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
  documentId: string | null;
  dataRoomId: string | null;
  groupId: string | null;
  audienceType: string;
  group: {
    id: string;
    name: string;
  } | null;
  tags: Array<{
    id: string;
    name: string;
    color: string | null;
  }>;
  _count: {
    views: number;
    invitationCampaigns: number;
  };
}

export interface Links {
  links: Link[];
  total: number;
  pageCount: number;
  servedPage: number;
  emptyReason?: "no_visible_rooms" | undefined;
}
