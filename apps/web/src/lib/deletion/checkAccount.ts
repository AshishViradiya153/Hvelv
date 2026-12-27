import "server-only";

import { db } from "@hvelv/db";

import type { AccountCheck, DeleteGate } from "@/lib/deletion/types";

export async function checkAccount(userId: string): Promise<AccountCheck> {
  const ownerRows = await db.query.Member.findMany({
    columns: {},
    where: { userId, role: "owner" },
    orderBy: { createdAt: "asc" },
    with: {
      Organization: {
        columns: { id: true, name: true, slug: true },
      },
    },
  });

  const ownedOrgs = ownerRows.map((row) => row.Organization);
  const gates: DeleteGate[] = [];

  if (ownedOrgs.length > 0) {
    gates.push({
      code: "owns_organizations",
      message:
        "You must delete or transfer ownership of all organizations you own before deleting your account.",
      links: ownedOrgs.flatMap((org) => [
        {
          label: `${org.name} - transfer ownership`,
          href: `/organization/${org.slug}/settings/members`,
        },
        {
          label: `${org.name} - delete organization`,
          href: `/organization/${org.slug}/settings`,
        },
      ]),
    });
  }

  return {
    target: "account",
    canDelete: gates.length === 0,
    gates,
  };
}
