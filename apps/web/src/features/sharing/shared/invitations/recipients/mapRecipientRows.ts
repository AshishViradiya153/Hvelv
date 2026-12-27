import type {
  LinkInvitationRecipientRow,
  LinkInviteRecipientRow,
  ViewerInvitationRow,
  ViewerInvitationRowView,
} from "@/features/sharing/shared/invitations/clientTypes";
import { lastSentAt } from "@/features/sharing/shared/invitations/shared.ts";

function withLastSentAt<
  T extends { sentAt: string | null; lastResentAt: string | null },
>(row: T): T & { lastSentAt: string | null } {
  return {
    ...row,
    lastSentAt: lastSentAt(row.sentAt, row.lastResentAt)?.toISOString() ?? null,
  };
}

export function mapLinkInvitationRecipients(
  recipients: LinkInvitationRecipientRow[],
): LinkInviteRecipientRow[] {
  return recipients.map(withLastSentAt);
}

export function mapViewerInvitations(
  invitations: ViewerInvitationRow[],
): ViewerInvitationRowView[] {
  return invitations.map(withLastSentAt);
}
