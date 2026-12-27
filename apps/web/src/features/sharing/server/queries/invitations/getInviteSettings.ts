import "server-only";

import { db, type InvitationDistributionMode } from "@hvelv/db";

export interface OrgInviteSettings {
  defaultDistributionMode: InvitationDistributionMode;
}

const DEFAULTS: OrgInviteSettings = {
  defaultDistributionMode: "SINGLE_LINK",
};

export async function getOrgInviteSettings(args: {
  organizationId: string;
}): Promise<OrgInviteSettings> {
  const settings = await db.query.OrgInvitationSettings.findFirst({
    columns: {
      defaultDistributionMode: true,
    },
    where: { organizationId: args.organizationId },
  });

  return settings ?? DEFAULTS;
}
