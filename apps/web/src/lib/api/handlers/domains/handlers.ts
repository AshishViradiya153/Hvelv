import type { MemberRole } from "@hvelv/db";

import "server-only";

import { NextRequest } from "next/server";

import { isAdmin } from "@/features/auth/shared/roles";
import {
  createOrganizationDomain,
  transformDomain,
} from "@/lib/api/customDomains";
import { ApiError } from "@/lib/api/errors";
import { readJsonBody } from "@/lib/api/utils";
import { emitAudit } from "@/lib/audit/emitAudit";
import type { RecordAuditLogOptions } from "@/lib/tinybird/recordAuditLog";
import { createDomainSchema } from "@/lib/validation/domainValidations";

export interface DomainActorArgs {
  organizationId: string;
  organizationSlug: string;
  userId: string;
  role: MemberRole;
  auditActor: RecordAuditLogOptions["actor"];
}

/** Defense in depth: domain mutations also require the permission here. */
export function assertDomainManagePermission(
  args: Pick<DomainActorArgs, "role">,
): void {
  if (!isAdmin(args.role)) {
    throw new ApiError({
      code: "forbidden",
      message: "You do not have permission to manage domains",
    });
  }
}

export async function createDomainCore(
  request: NextRequest,
  args: DomainActorArgs,
) {
  assertDomainManagePermission(args);
  const body = await readJsonBody(request);
  const data = createDomainSchema.parse(body);

  const { domain } = await createOrganizationDomain({
    organizationId: args.organizationId,
    slug: data.slug,
    expiredUrl: data.expiredUrl,
    notFoundUrl: data.notFoundUrl,
  });

  await emitAudit(
    {
      organizationId: args.organizationId,
      action: "DOMAIN_CREATED",
      actor: args.auditActor,
      targets: [
        { type: "domain", id: domain.id, metadata: { name: domain.slug } },
      ],
    },
    "domain-created",
  );
  return transformDomain(domain);
}
