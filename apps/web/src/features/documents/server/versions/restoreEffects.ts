import "server-only";

import type { NextRequest } from "next/server";
import { waitUntil } from "@vercel/functions";

import { db, type NodeSpaceType } from "@hvelv/db";

import type { ApiKeyContext } from "@/features/auth/server";
import { revalidateOrgLinkData } from "@/features/links/server";
import { emit, notifyDocumentRestored } from "@/features/notifications/server";
import {
  apiActor,
  userActor,
  type AuditActorSource,
} from "@/lib/audit/auditActor";
import {
  auditVersionRestored,
  auditVersionRestoredApi,
} from "@/lib/audit/dataroomVersionRestoreAudit";
import { emitAudit } from "@/lib/audit/emitAudit";

import { listDocumentDataRoomIds } from "./listDocumentDataRoomIds";
import type { RestoreVersionResult } from "./restoreDocumentVersion";

type RestoreActor =
  | { kind: "user"; user: AuditActorSource }
  | { kind: "api_key"; context: ApiKeyContext; request: NextRequest };

export async function emitRestoreEffects({
  organizationId,
  actor,
  result,
}: {
  organizationId: string;
  actor: RestoreActor;
  result: RestoreVersionResult;
}): Promise<string[]> {
  revalidateOrgLinkData(organizationId);

  const doc = result.document;
  const api = actor.kind === "api_key" ? actor.context : null;
  const versions = {
    previousVersionNumber: result.previousVersionNumber,
    targetVersionNumber: result.targetVersionNumber,
    previousVersionId: result.previousVersionId,
    targetVersionId: result.targetVersionId,
    operationId: result.operationId,
  };

  // Post-commit: an audit failure must never mask the committed restore.
  try {
    await emitAudit(
      {
        organizationId,
        action: "DATAROOM_DOCUMENT_VERSION_RESTORED",
        actor:
          actor.kind === "api_key"
            ? apiActor(actor.context)
            : userActor(actor.user),
        targets: [
          { type: "document", id: doc.id, metadata: { name: doc.name } },
        ],
        metadata: {
          previousVersionNumber: result.previousVersionNumber,
          versionNumber: result.targetVersionNumber,
          operationId: result.operationId,
          ...(api ? { apiKeyId: api.apiKeyId } : { source: "dashboard" }),
        },
        req: actor.kind === "api_key" ? actor.request : undefined,
      },
      api ? "api-version-restore" : "version-restore",
    );
  } catch (error) {
    console.error("[version-restore] org audit failed", {
      organizationId,
      documentId: doc.id,
      error: error instanceof Error ? error.message : String(error),
    });
  }

  let roomIds: string[] = [];
  try {
    roomIds = await listDocumentDataRoomIds({
      organizationId,
      documentId: doc.id,
    });
  } catch (error) {
    console.error("[version-restore] room lookup failed", {
      organizationId,
      documentId: doc.id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
  // Room audits are independent ingests; run concurrently and never let
  // one rejection mask the committed restore or skip the notification.
  const roomAuditResults = await Promise.allSettled(
    roomIds.map(async (roomId) => {
      if (actor.kind === "api_key") {
        await auditVersionRestoredApi({
          organizationId,
          dataRoomId: roomId,
          actor: apiActor(actor.context),
          req: actor.request,
          document: doc,
          ...versions,
          apiKeyId: actor.context.apiKeyId,
        });
      } else {
        await auditVersionRestored({
          organizationId,
          dataRoomId: roomId,
          user: actor.user,
          document: doc,
          ...versions,
        });
      }
    }),
  );
  roomAuditResults.forEach((result, index) => {
    if (result.status === "rejected") {
      console.error("[version-restore] room audit failed", {
        organizationId,
        documentId: doc.id,
        dataRoomId: roomIds[index],
        error:
          result.reason instanceof Error
            ? result.reason.message
            : String(result.reason),
      });
    }
  });

  const userId =
    actor.kind === "api_key" ? actor.context.userId : actor.user.id;
  // Personal-only docs are private: no org-admin notification (mirrors the
  // webhook guard in restoreDocumentVersion).
  const placements = await db.query.node
    .findMany({
      columns: { spaceType: true },
      where: {
        documentId: doc.id,
        organizationId,
        status: "active",
      },
    })
    .catch((error: unknown) => {
      console.error("[version-restore] placement lookup failed", {
        organizationId,
        documentId: doc.id,
        error: error instanceof Error ? error.message : String(error),
      });
      return [] as Array<{ spaceType: NodeSpaceType }>;
    });
  const hasSharedPlacement = placements.some(
    (placement) => placement.spaceType !== "PERSONAL",
  );
  if (hasSharedPlacement) {
    waitUntil(
      emit("document:restored", () =>
        notifyDocumentRestored({
          organizationId,
          documentId: doc.id,
          documentName: doc.name,
          fromVersionNumber: result.previousVersionNumber,
          toVersionNumber: result.targetVersionNumber,
          operationId: result.operationId,
          actorUserId: userId,
        }),
      ),
    );
  }

  return roomIds;
}
