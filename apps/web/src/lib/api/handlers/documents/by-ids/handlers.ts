import { db, type MemberRole } from "@hvelv/db";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  asUserId,
  type OrganizationId,
  type UserId,
} from "@hvelv/shared/lib/ids";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import {
  clientCacheHeaders,
  isUnchanged,
  notModifiedResponse,
} from "@/lib/api/clientCache";
import { filterAccessibleDocuments } from "@/lib/api/documentOwnership";
import { parseUuidListParam } from "@/lib/api/placementParams";
import { contentEtag } from "@/lib/storage/httpEtag";

/** How long a document list may be reused before it is asked for again. */
const DOCS_BY_IDS_MAX_AGE_SEC = 60;

export interface DocumentsActorArgs {
  organizationId: OrganizationId;
  userId: UserId;
  role: MemberRole;
}

type ByIdsCoreResult =
  | { notModified: true; etag: string }
  | {
      notModified: false;
      documents: Array<{
        id: string;
        name: string;
        contentType: string | null;
      }>;
      etag?: string | undefined;
    }
  | { notModified: false; documents: []; etag?: undefined };

async function getDocumentsByIdsCore(
  request: NextRequest,
  context: DocumentsActorArgs,
): Promise<ByIdsCoreResult> {
  const searchParams = request.nextUrl.searchParams;
  const idsParam = searchParams.get("ids");

  if (!idsParam) {
    return { notModified: false, documents: [] };
  }

  const documentIds = parseUuidListParam(idsParam, "document ID", { max: 100 });

  if (documentIds.length === 0) {
    return { notModified: false, documents: [] };
  }

  const accessibleIds = await filterAccessibleDocuments(context, documentIds);
  if (accessibleIds.size === 0) {
    return { notModified: false, documents: [] };
  }

  const documents = await db.query.document.findMany({
    columns: {
      id: true,
      name: true,
      contentType: true,
    },
    where: {
      id: { in: [...accessibleIds] },
      organizationId: context.organizationId,
      status: "active",
    },
    orderBy: { name: "asc" },
  });

  const etag = contentEtag(documents);

  if (isUnchanged(request, etag)) {
    return { notModified: true, etag };
  }

  return { notModified: false, documents, etag };
}

export async function getDocumentsByIdsV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  const result = await getDocumentsByIdsCore(request, {
    organizationId: context.organizationId,
    userId: asUserId(actor.userId),
    role: actor.role,
  });
  if (result.notModified) {
    return notModifiedResponse({
      etag: result.etag,
      maxAgeSeconds: DOCS_BY_IDS_MAX_AGE_SEC,
    });
  }
  const etag = result.etag;
  return NextResponse.json(
    { data: { documents: result.documents } },
    etag
      ? {
          headers: clientCacheHeaders({
            etag,
            maxAgeSeconds: DOCS_BY_IDS_MAX_AGE_SEC,
          }),
        }
      : {},
  );
}
