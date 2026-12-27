import {
  Account as AccountTable,
  Session as SessionTable,
  User as UserTable,
  Verification as VerificationTable,
} from "../drizzle/schema/auth.js";
import {
  document as documentTable,
  DocumentVersion as DocumentVersionTable,
} from "../drizzle/schema/document.js";
import { Link as LinkTable } from "../drizzle/schema/link.js";
import {
  NotificationPreference as NotificationPreferenceTable,
  Notification as NotificationTable,
} from "../drizzle/schema/notification.js";
import {
  Invitation as InvitationTable,
  Member as MemberTable,
  Organization as OrganizationTable,
} from "../drizzle/schema/organization.js";

export type Account = typeof AccountTable.$inferSelect;
export type Session = typeof SessionTable.$inferSelect;
export type User = typeof UserTable.$inferSelect;
export type Verification = typeof VerificationTable.$inferSelect;

export type Organization = typeof OrganizationTable.$inferSelect;
export type Member = typeof MemberTable.$inferSelect;
export type Invitation = typeof InvitationTable.$inferSelect;

export type Document = typeof documentTable.$inferSelect;
export type DocumentVersion = typeof DocumentVersionTable.$inferSelect;
export type Link = typeof LinkTable.$inferSelect;

export type Notification = typeof NotificationTable.$inferSelect;
export type NotificationPreference =
  typeof NotificationPreferenceTable.$inferSelect;
