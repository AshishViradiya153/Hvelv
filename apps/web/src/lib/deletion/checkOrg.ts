import "server-only";

import { db } from "@hvelv/db";

import type { DeleteGate, OrgCheck } from "@/lib/deletion/types";

export async function checkOrg(args: {
  organizationId: string;
  role: string | null | undefined;
}): Promise<OrgCheck> {
  const { organizationId, role } = args;

  const gates: DeleteGate[] = [];

  if (role !== "owner") {
    gates.push({
      code: "not_owner",
      message: "Only organization owners can delete the organization.",
    });
  }

  const org = await db.query.Organization.findFirst({
    columns: { id: true, name: true },
    where: { id: organizationId },
  });

  if (!org) {
    gates.push({
      code: "organization_not_found",
      message: "Organization not found.",
    });
  }

  return {
    target: "organization",
    canDelete: gates.length === 0,
    gates,
    ...(org ? { orgName: org.name } : {}),
  };
}
