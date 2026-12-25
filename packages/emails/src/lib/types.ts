/** View-model the app passes to invitation emails. */
export interface SecurityMeta {
  emailProtected: boolean;
  emailAuthenticated: boolean;
  hasPassword: boolean;
  enableAgreement: boolean;
  expiresAt: string | null;
  allowDownload: boolean;
}

/** What kind of content an invitation email points at. */
export type InviteContext = "DOCUMENT" | "DATAROOM" | "FILE_REQUEST";
