import "server-only";

import { cookies } from "next/headers";
import { waitUntil } from "@vercel/functions";

import { db, eq } from "@hvelv/db";
import { dataRoomQuestion } from "@hvelv/db/schema";

import { type ActionOutcome } from "@/features/auth/server/flows/actionMiddleware";
import { featureAllowed } from "@/features/billing/server/assertPlanLimit";
import { guardViewerLink } from "@/features/datarooms/server/rooms/archiveGate";
import {
  DATAROOM_SESSION_COOKIE,
  getDataroomSession,
} from "@/features/datarooms/server/rooms/session";
import { notifyQuestionAsked } from "@/features/notifications/server/emitters/board/questions";
import { emit } from "@/features/notifications/server/emitters/run";
import {
  aggregateNodePerms,
  resolveEffectivePerms,
} from "@/features/sharing/server/permissions/effectivePerms";
import {
  loadLinkPolicy,
  policyOk,
} from "@/features/viewer/server/session/resolveSession";
import { groupAccessStillValid } from "@/features/viewer/server/view/auth/gate/authorizeDataroomGroup";
import { isPreviewCookieFor } from "@/features/viewer/server/view/links/access/linkPreviewCookie";
import { fromZodError, publicErrorMessage } from "@/lib/api/errors";
import { enforceRateLimit } from "@/lib/api/rateLimit";
import { auditQuestionAsked } from "@/lib/audit/dataroomQaAudit";
import { decText, encText } from "@/lib/crypto/encrypt";
import { andAll } from "@/lib/db/sqlPredicates";
import { sendQuestionAskedEmail } from "@/lib/emails/sendQuestionAsked";
import { idempotencyKeyOrNull } from "@/lib/idempotency/validateKey";
import { redis } from "@/lib/redis";
import { buildQaAskedDispatch } from "@/lib/webhooks/emitOperations";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

import {
  createViewerQuestionSchema,
  type ViewerQuestionCreateOptions,
} from "./shared";

/** Bound to the httpOnly dataroom session cookie - client IDs alone are not enough. */
export async function createViewerQuestion(
  params: ViewerQuestionCreateOptions,
): Promise<ActionOutcome<{ id: string; question: string }>> {
  try {
    const {
      question: rawQuestion,
      dataRoomId: rawDataRoomId,
      viewerId: rawViewerId,
      organizationId: rawOrganizationId,
      linkId: rawLinkId,
    } = params;

    const validationResult = createViewerQuestionSchema.safeParse({
      question: rawQuestion,
      dataRoomId: rawDataRoomId,
      viewerId: rawViewerId,
      organizationId: rawOrganizationId,
      linkId: rawLinkId,
      nodeId: params.nodeId,
      documentId: params.documentId,
    });

    if (!validationResult.success) {
      const zodErrorResponse = fromZodError(validationResult.error);
      return {
        success: false,
        error: zodErrorResponse.error.message,
      };
    }

    const {
      question,
      dataRoomId,
      viewerId: claimedViewerId,
      organizationId: claimedOrganizationId,
      linkId: claimedLinkId,
    } = validationResult.data;

    const cookieStore = await cookies();

    // A preview has no viewer to attribute a question to; refuse, or a leftover
    // session cookie would post a real one.
    if (isPreviewCookieFor(cookieStore, claimedLinkId)) {
      return {
        success: false,
        error:
          "This is a preview of your link. Asking a question is switched off because a preview is not recorded as a visit.",
      };
    }

    const sessionId = cookieStore.get(DATAROOM_SESSION_COOKIE)?.value;
    if (!sessionId) {
      return {
        success: false,
        error: "Viewer session required. Please view the data room first.",
      };
    }

    const session = await getDataroomSession(sessionId);
    if (!session) {
      return {
        success: false,
        error: "Viewer session expired. Please refresh and try again.",
      };
    }

    if (
      session.linkId !== claimedLinkId ||
      session.dataRoomId !== dataRoomId ||
      session.organizationId !== claimedOrganizationId ||
      !session.viewerId ||
      session.viewerId !== claimedViewerId
    ) {
      return {
        success: false,
        error: "Viewer session does not match this data room",
      };
    }

    // A link policy change ends the session, as for every session reader.
    const linkPolicy = await loadLinkPolicy(session.linkId);
    if (!linkPolicy || !policyOk(session, linkPolicy)) {
      return {
        success: false,
        error: "Viewer session expired. Please refresh and try again.",
      };
    }

    const viewerId = session.viewerId;
    const organizationId = session.organizationId;
    const linkId = session.linkId;

    // Runs AFTER session binding, keyed on the proven identity — keying on claimed ids let callers
    // rotate viewerId to bypass the per-viewer bound (or burn someone else's quota).
    await enforceRateLimit({
      namespace: "internal",
      identifier: `${organizationId}:${linkId}:${viewerId}`,
      bucket: "viewer-questions",
      limit: 10,
      windowSeconds: 60,
      failClosed: true,
    });

    if (!(await featureAllowed(organizationId, "qa"))) {
      return {
        success: false,
        error: "Q&A is not available on this plan.",
      };
    }

    const dataroom = await db.query.dataRoom.findFirst({
      columns: {
        id: true,
        name: true,
        enableQA: true,
        organizationId: true,
        isArchived: true,
      },
      where: { id: dataRoomId, organizationId },
    });

    if (!dataroom) {
      return {
        success: false,
        error: "Data room not found",
      };
    }

    if (dataroom.isArchived) {
      return {
        success: false,
        error: "Data room is no longer available",
      };
    }

    if (!dataroom.enableQA) {
      return {
        success: false,
        error: "Q&A is not enabled for this data room",
      };
    }

    const viewer = await db.query.Viewer.findFirst({
      columns: { id: true, email: true, verified: true },
      where: { id: viewerId, organizationId },
    });
    if (!viewer) {
      return {
        success: false,
        error: "Viewer not found or access denied",
      };
    }
    // Eligible askers are verified identities only: a claimed email on a
    // no-OTP link must not attribute questions to a spoofable address.
    if (!viewer.verified) {
      return {
        success: false,
        error: "Please verify your email before asking a question.",
      };
    }

    // Optional room context: node/document must belong to this room.
    let questionNodeId: string | null = null;
    let questionDocumentId: string | null = null;
    const requestedDocumentId = validationResult.data.documentId ?? null;
    if (validationResult.data.nodeId) {
      const node = await db.query.node.findFirst({
        columns: { id: true, documentId: true },
        where: {
          id: validationResult.data.nodeId,
          dataRoomId,
          organizationId,
          status: "active",
        },
      });
      if (!node) {
        return {
          success: false,
          error: "Selected item was not found in this data room",
        };
      }
      if (requestedDocumentId && requestedDocumentId !== node.documentId) {
        return {
          success: false,
          error: "Selected document does not match the selected item",
        };
      }
      questionNodeId = node.id;
      questionDocumentId = node.documentId ?? null;
    } else if (requestedDocumentId) {
      const node = await db.query.node.findFirst({
        columns: { id: true },
        where: {
          documentId: requestedDocumentId,
          dataRoomId,
          organizationId,
          nodeType: "DOCUMENT",
          status: "active",
        },
      });
      if (!node) {
        return {
          success: false,
          error: "Selected document was not found in this data room",
        };
      }
      // Bare-document questions key visibility by documentId only: a
      // single arbitrary placement must not hide the question.
      questionNodeId = null;
      questionDocumentId = requestedDocumentId;
    }

    const link = await db.query.Link.findFirst({
      columns: {
        id: true,
        isActive: true,
        isArchived: true,
        expiresAt: true,
        domainId: true,
        dataRoomId: true,
        audienceType: true,
        groupId: true,
        allowDownload: true,
      },
      where: { id: linkId, dataRoomId, organizationId },
      with: {
        Domain: { columns: { archived: true, verified: true } },
        dataRoom: { columns: { isArchived: true } },
      },
    });
    if (!link) {
      return {
        success: false,
        error: "Link not found, archived, or access denied",
      };
    }
    try {
      guardViewerLink({
        ...link,
        domain: link.Domain,
        dataRoom: link.dataRoom,
      });
    } catch {
      return {
        success: false,
        error: "Link not found, archived, or access denied",
      };
    }
    if (
      !(await groupAccessStillValid({
        audienceType: link.audienceType,
        groupId: link.groupId,
        viewerId,
        organizationId,
      }))
    ) {
      return {
        success: false,
        error: "Viewer does not have access to this link",
      };
    }

    // Context must be viewable through THIS link (same judgment as
    // published-QA visibility): asking about an unseen item would
    // otherwise publish its wording to audiences who can see it.
    if (questionNodeId || questionDocumentId) {
      const placements = questionNodeId
        ? [{ id: questionNodeId }]
        : await db.query.node.findMany({
            columns: { id: true },
            where: {
              documentId: questionDocumentId as string,
              dataRoomId,
              organizationId,
              nodeType: "DOCUMENT",
              status: "active",
            },
          });
      const perms = await resolveEffectivePerms(db, {
        dataRoomId,
        nodeIds: placements.map((placement) => placement.id),
        linkId: link.id,
        audienceType: link.audienceType,
        linkGroupId: link.groupId,
        linkAllowDownload: link.allowDownload === true,
      });
      const canView = questionNodeId
        ? perms.get(questionNodeId)?.canView === true
        : aggregateNodePerms(
            perms,
            placements.map((placement) => placement.id),
          ).canView;
      if (!canView) {
        return {
          success: false,
          error: "Selected item was not found in this data room",
        };
      }
    }

    // Prefer the session's view when present; otherwise any view for this pair.
    const view = await db.query.View.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.linkId, linkId),
            eq(t.viewerId, viewerId),
            ...(session.viewId ? [eq(t.id, session.viewId)] : []),
          ),
      },
    });
    if (!view) {
      return {
        success: false,
        error: "Viewer does not have access to this link",
      };
    }

    // Idempotency claim bound to the proven session identity: a retry
    // with the same key replays the first insert instead of duplicating
    // the question + team email.
    const idempotencyKey = idempotencyKeyOrNull(params.idempotencyKey);
    const dedupeKey = idempotencyKey
      ? `viewer-question:${organizationId}:${linkId}:${viewerId}:${idempotencyKey}`
      : null;
    if (dedupeKey && redis) {
      const claimed = await redis.set(dedupeKey, "pending", {
        nx: true,
        ex: 600,
      });
      if (!claimed) {
        const existingId = await redis.get<string>(dedupeKey);
        if (existingId && existingId !== "pending") {
          const existing = await db.query.dataRoomQuestion.findFirst({
            columns: { id: true, question: true },
            where: {
              id: existingId,
              viewerId,
              linkId,
              dataRoomId,
            },
          });
          if (existing) {
            return {
              success: true,
              data: { id: existing.id, question: decText(existing.question) },
            };
          }
        }
        return {
          success: false,
          error:
            "This question is already being submitted. Please wait a moment.",
        };
      }
    }

    const { question: createdQuestion, dispatch: qaDispatch } = await db
      .transaction(async (tx) => {
        const [inserted] = await tx
          .insert(dataRoomQuestion)
          .values({
            question: encText(question),
            dataRoomId,
            viewerId,
            linkId,
            nodeId: questionNodeId,
            documentId: questionDocumentId,
            status: "OPEN",
            priority: "NORMAL",
          })
          .returning({ id: dataRoomQuestion.id });

        if (!inserted) {
          throw new Error("Failed to create question");
        }

        const dispatch = await buildQaAskedDispatch(tx, {
          organizationId,
          dataroom: { id: dataroom.id, name: dataroom.name },
          question: { id: inserted.id, text: question },
          askedBy: {
            type: "VIEWER",
            id: viewer.id,
            email: viewer.email,
          },
          link: { id: linkId },
        });
        return { question: inserted, dispatch };
      })
      .catch(async (error: unknown) => {
        // Release the claim so the same-key retry can proceed.
        if (dedupeKey && redis) {
          await redis.del(dedupeKey).catch(() => undefined);
        }
        throw error;
      });

    if (dedupeKey && redis) {
      await redis
        .set(dedupeKey, createdQuestion.id, { ex: 600 })
        .catch(() => undefined);
    }

    waitUntil(
      sendQuestionAskedEmail(createdQuestion.id).catch((error: unknown) => {
        console.error("Failed to send question asked notification:", error);
      }),
    );
    waitUntil(
      emit("question:asked", () => notifyQuestionAsked(createdQuestion.id)),
    );

    enqueueWebhooks(organizationId, qaDispatch);

    auditQuestionAsked({
      organizationId,
      dataRoomId,
      question: {
        id: createdQuestion.id,
        text: question,
      },
      actor: {
        type: "VIEWER",
        id: viewer.id,
        email: viewer.email,
      },
    });

    return {
      success: true,
      data: {
        id: createdQuestion.id,
        question,
      },
    };
  } catch (error) {
    console.error("Create viewer question action error:", error);
    return {
      success: false,
      error: publicErrorMessage(
        error,
        "An unexpected error occurred",
        "qa:viewer-question",
      ),
    };
  }
}
