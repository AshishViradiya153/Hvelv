import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { and, db, eq, inArray } from "@hvelv/db";
import { document, DocumentVersion, Member } from "@hvelv/db/schema";

import { contentScopeForRole } from "@/features/auth/shared/roles";
import type { UserSessionContext } from "@/lib/api/context";
import { isDocumentAccessible } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import { getMemberRole as getActorRoleForUser } from "@/lib/api/roleHolders";
import { generateAccessToken } from "@/lib/trigger/utils/status";

async function assertAccessibleVersions(
  userId: string,
  documentVersionIds: string[],
): Promise<Set<string>> {
  if (documentVersionIds.length === 0) return new Set();

  // Membership alone is not document access: enforce owner/library/room ACL.
  const rows = await db
    .select({
      id: DocumentVersion.id,
      documentId: DocumentVersion.documentId,
      organizationId: document.organizationId,
      role: Member.role,
    })
    .from(DocumentVersion)
    .innerJoin(document, eq(document.id, DocumentVersion.documentId))
    .innerJoin(
      Member,
      and(
        eq(Member.organizationId, document.organizationId),
        eq(Member.userId, userId),
      ),
    )
    .where(inArray(DocumentVersion.id, documentVersionIds));

  const accessible = new Set<string>();
  const scopeByOrg = new Map<string, "ALL" | "SHARED">();
  for (const row of rows) {
    if (!scopeByOrg.has(row.organizationId)) {
      const role = await getActorRoleForUser(
        db,
        row.organizationId,
        userId,
      ).catch(() => null);
      if (!role) continue;
      scopeByOrg.set(row.organizationId, contentScopeForRole(role));
    }
    if (
      await isDocumentAccessible({
        organizationId: row.organizationId,
        documentId: row.documentId,
        userId,
        scope: scopeByOrg.get(row.organizationId) ?? "SHARED",
      })
    ) {
      accessible.add(row.id);
    }
  }
  return accessible;
}

export async function getProgressToken(
  request: NextRequest,
  context: UserSessionContext,
) {
  const documentVersionId = new URL(request.url).searchParams.get(
    "documentVersionId",
  );

  if (!documentVersionId) {
    throw new ApiError({
      code: "bad_request",
      message: "Document version ID is required",
    });
  }

  const allowed = await assertAccessibleVersions(context.userId, [
    documentVersionId,
  ]);

  if (!allowed.has(documentVersionId)) {
    throw new ApiError({
      code: "not_found",
      message: "Document version not found",
    });
  }

  const publicAccessToken = await generateAccessToken([
    `version:${documentVersionId}`,
  ]);

  return NextResponse.json({ publicAccessToken });
}
