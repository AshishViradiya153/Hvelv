import "server-only";

import { NextRequest } from "next/server";

import { and, db, eq, ne } from "@hvelv/db";
import { Domain } from "@hvelv/db/schema";

import { getDomainOrThrow, transformDomain } from "@/lib/api/customDomains";
import { ApiError } from "@/lib/api/errors";
import {
  assertDomainManagePermission,
  type DomainActorArgs,
} from "@/lib/api/handlers/domains/handlers";
import type { RouteParams } from "@/lib/api/routeParams";
import { emitAudit } from "@/lib/audit/emitAudit";
import { advisoryXactLock } from "@/lib/db/advisoryLock";

interface DomainRouteParams extends RouteParams {
  domain: string;
}

export async function setPrimaryDomainCore(
  _request: NextRequest,
  args: DomainActorArgs,
  params: DomainRouteParams,
) {
  assertDomainManagePermission(args);
  const domain = await getDomainOrThrow({
    organizationId: args.organizationId,
    domain: params.domain,
  });

  if (domain.archived) {
    throw new ApiError({
      code: "unprocessable_entity",
      message: "Archived domains cannot be made primary.",
    });
  }
  if (!domain.verified) {
    throw new ApiError({
      code: "unprocessable_entity",
      message: "Verify the domain before making it primary.",
    });
  }

  const { updated: updatedDomain, becamePrimary } = await db.transaction(
    async (tx) => {
      // Same per-org lock as domain create: exactly one primary per org.
      await advisoryXactLock(tx, `domain:primary:${args.organizationId}`);
      // Re-assert under the lock: archive/revoke may have raced the check.
      const fresh = await tx.query.Domain.findFirst({
        columns: { archived: true, verified: true, primary: true },
        where: { id: domain.id, organizationId: args.organizationId },
      });
      const becamePrimary = fresh?.primary !== true;
      if (!fresh || fresh.archived || !fresh.verified) {
        throw new ApiError({
          code: "unprocessable_entity",
          message: fresh?.archived
            ? "Archived domains cannot be made primary."
            : "Verify the domain before making it primary.",
        });
      }
      await tx
        .update(Domain)
        .set({ primary: false })
        .where(
          and(
            eq(Domain.organizationId, args.organizationId),
            ne(Domain.id, domain.id),
            eq(Domain.primary, true),
          ),
        );
      const [updated] = await tx
        .update(Domain)
        .set({ primary: true })
        .where(
          and(
            eq(Domain.id, domain.id),
            eq(Domain.organizationId, args.organizationId),
            eq(Domain.archived, false),
            eq(Domain.verified, true),
          ),
        )
        .returning();
      if (!updated) {
        throw new ApiError({
          code: "not_found",
          message: "Domain not found",
        });
      }
      return { updated, becamePrimary };
    },
  );

  if (becamePrimary)
    await emitAudit(
      {
        organizationId: args.organizationId,
        action: "DOMAIN_PRIMARY_CHANGED",
        actor: args.auditActor,
        targets: [
          {
            type: "domain",
            id: updatedDomain.id,
            metadata: { name: updatedDomain.slug },
          },
        ],
      },
      "domain-primary-changed",
    );
  return transformDomain(updatedDomain);
}
