import "server-only";

import { eq, exists, notInArray, sql, type SQL } from "@hvelv/db";
import {
  LinkInvitationCampaign,
  LinkInvitationRecipient,
} from "@hvelv/db/schema";

import { INACTIVE_RECIPIENT_STATUSES } from "@/features/sharing/shared/invitations/shared.ts";
import { andAll, orAll } from "@/lib/db/sqlPredicates";

type RecipientTable = typeof LinkInvitationRecipient;

/** The campaign decides the org; a recipient id from another org never reaches the row. */
export function recipientInOrg(recipientId: string, organizationId: string) {
  return {
    id: recipientId,
    LinkInvitationCampaign: { organizationId },
  };
}

export function invitationWhere(
  linkId: string,
  t: RecipientTable,
  email?: string | null,
  linkTypeContext?: "FILE_REQUEST",
): SQL {
  const normalizedEmail = email?.trim().toLowerCase();
  const statusCond = notInArray(t.status, [...INACTIVE_RECIPIENT_STATUSES]);

  const campaignExists = (extra?: SQL) =>
    exists(
      sql`(select 1 from ${LinkInvitationCampaign} where ${LinkInvitationCampaign.id} = ${t.campaignId} and ${LinkInvitationCampaign.linkId} = ${linkId}${linkTypeContext ? sql` and ${LinkInvitationCampaign.linkTypeContext} = ${linkTypeContext}` : sql``}${extra ? sql` and ${extra}` : sql``})`,
    );

  return andAll(
    statusCond,
    orAll(
      eq(t.childLinkId, linkId),
      andAll(
        campaignExists(),
        ...(normalizedEmail ? [eq(t.recipientEmail, normalizedEmail)] : []),
      ),
    ),
  );
}

export function fileRequestWhere(
  linkId: string,
  t: RecipientTable,
  email?: string | null,
): SQL {
  const normalizedEmail = email?.trim().toLowerCase();
  if (normalizedEmail) {
    return invitationWhere(linkId, t, normalizedEmail, "FILE_REQUEST");
  }
  return andAll(
    eq(t.childLinkId, linkId),
    exists(
      sql`(select 1 from ${LinkInvitationCampaign} where ${LinkInvitationCampaign.id} = ${t.campaignId} and ${LinkInvitationCampaign.linkTypeContext} = ${"FILE_REQUEST"})`,
    ),
    notInArray(t.status, [...INACTIVE_RECIPIENT_STATUSES]),
  );
}
