import {
  processSlug,
  validateLinkSlug,
} from "@/features/links/shared/utils/linkSlugValidation";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { and, db, eq, exists, isNull, ne, sql } from "@hvelv/db";
import { Domain } from "@hvelv/db/schema";
import { publicAppHostname } from "@hvelv/shared/lib/brand";
import { normalizeDomain } from "@hvelv/shared/lib/domain";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { ApiError } from "@/lib/api/errors";
import { andAll } from "@/lib/db/sqlPredicates";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { isUuid } from "@/lib/utils/isUuid";

async function checkSlugCore(request: NextRequest, organizationId: string) {
  const context = { organizationId };
  const searchParams = request.nextUrl.searchParams;
  const linkSlug = searchParams.get("linkSlug");
  const domainSlug = searchParams.get("domainSlug");
  const linkId = searchParams.get("linkId");

  if (!linkSlug) {
    throw new ApiError({
      code: "bad_request",
      message: "Link slug parameter is required",
    });
  }

  if (linkId && !isUuid(linkId)) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid identifier parameter",
    });
  }

  if (!domainSlug) {
    throw new ApiError({
      code: "bad_request",
      message: "Domain slug parameter is required",
    });
  }

  const trimmedSlug = linkSlug.trim();

  const translate = await serverMsgTranslator();
  const validationError = validateLinkSlug(trimmedSlug);
  if (validationError) {
    return {
      available: false,
      error: translate(validationError),
    };
  }

  const processedSlug = processSlug(trimmedSlug);
  if (processedSlug === null) {
    return {
      available: false,
      error: "Invalid slug format",
    };
  }

  const normalizedDomainSlug = normalizeDomain(domainSlug);
  const mainAppDomainSlug = publicAppHostname();
  const isAppDomain =
    !!mainAppDomainSlug && normalizedDomainSlug === mainAppDomainSlug;

  if (!isAppDomain) {
    const domain = await db.query.Domain.findFirst({
      columns: { id: true },
      where: {
        slug: normalizedDomainSlug,
        organizationId: context.organizationId,
        // Creation only accepts live domains; an unverified/archived one
        // here would report a slug as taken that can never be used.
        verified: true,
        archived: false,
      },
    });

    if (!domain) {
      return {
        available: false,
        error: "Domain not found",
      };
    }
  }

  const existingLink = await db.query.Link.findFirst({
    columns: { id: true },
    where: {
      RAW: (t) => {
        const linkConditions = [
          // Same NFC-folded probe as create/update conflict checks.
          sql`lower(normalize(${t.key}, NFC)) = ${processedSlug}`,
          isAppDomain
            ? isNull(t.domainId)
            : exists(
                db
                  .select({ one: sql`1` })
                  .from(Domain)
                  .where(
                    and(
                      eq(Domain.slug, normalizedDomainSlug),
                      eq(Domain.id, t.domainId),
                    ),
                  ),
              ),
        ];
        if (linkId) {
          linkConditions.push(ne(t.id, linkId));
        }
        return andAll(...linkConditions);
      },
    },
  });

  if (existingLink) {
    return {
      available: false,
      error: "This link already exists.",
    };
  }

  return {
    available: true,
    error: null as string | null,
  };
}

export async function checkSlugV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  assertOrgScoped(actorFromApiKey(context));
  return NextResponse.json({
    data: await checkSlugCore(request, context.organizationId),
  });
}
