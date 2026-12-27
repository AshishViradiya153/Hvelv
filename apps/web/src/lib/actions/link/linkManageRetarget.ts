import "server-only";

import { db } from "@hvelv/db";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import { featureAllowed } from "@/features/billing/server/assertPlanLimit";
import { retargetLinkDocumentCore } from "@/features/links/server/retargetLinkDocument";
import { fromZodError, publicErrorMessage } from "@/lib/api/errors";
import { auditDocLinkRetarget } from "@/lib/audit/dataroomAdminAudit";
import { linkActionMessages } from "@/lib/i18n/linkActionMessages";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

import {
  retargetLinkDocumentSchema,
  type RetargetLinkDocumentOptions,
} from "./shared";

export const retargetLinkDocument = withActionAuthAndOrg<
  RetargetLinkDocumentOptions,
  {
    linkId: string;
    documentId: string;
    documentName: string;
    fromDocumentId: string | null;
    childCount: number;
  }
>(
  async (
    context: OrgActionContext,
    params: RetargetLinkDocumentOptions,
  ): Promise<
    ActionOutcome<{
      linkId: string;
      documentId: string;
      documentName: string;
      fromDocumentId: string | null;
      childCount: number;
    }>
  > => {
    const translate = await serverMsgTranslator();
    const m = linkActionMessages;
    const parsed = retargetLinkDocumentSchema.safeParse(params);
    if (!parsed.success) {
      const zodErrorResponse = fromZodError(parsed.error);
      return { success: false, error: zodErrorResponse.error.message };
    }

    const organizationId = context.organization.id;
    const { linkId, documentId } = parsed.data;

    if (!(await featureAllowed(organizationId, "linkRetarget"))) {
      return {
        success: false,
        error: translate(m.retargetRequiresBusiness),
      };
    }

    try {
      const result = await db.transaction((tx) =>
        retargetLinkDocumentCore(tx, {
          linkId,
          organizationId,
          documentId,
          userId: context.user.id,
          scope: contentScopeForRole(context.role),
        }),
      );

      if (!result.ok) {
        switch (result.error.code) {
          case "link_not_found":
            return { success: false, error: translate(m.linkNotFound) };
          case "unsupported_link_type":
            return {
              success: false,
              error: translate(m.unsupportedRetargetLinkType),
            };
          case "link_archived":
            return {
              success: false,
              error: translate(m.linkArchivedCannotRetarget),
            };
          case "same_document":
            return { success: false, error: translate(m.sameDocumentRetarget) };
          case "document_not_found":
          case "document_inaccessible":
            return {
              success: false,
              error: translate(m.documentNotFoundOrDenied),
            };
          case "document_archived":
            return {
              success: false,
              error: translate(m.archivedCannotRetarget),
            };
          case "document_deleted":
            return {
              success: false,
              error: translate(m.deletedCannotRetarget),
            };
          case "agreement_document_not_allowed":
            return {
              success: false,
              error: translate(m.agreementCannotRetarget),
            };
          case "key_conflict":
            return {
              success: false,
              error: translate(m.failedRetargetLinkDocument),
            };
          case "failed":
          default:
            return {
              success: false,
              error: translate(m.failedRetargetLinkDocument),
            };
        }
      }

      enqueueWebhooks(organizationId, result.data.dispatch);

      auditDocLinkRetarget(
        organizationId,
        context.user,
        {
          id: result.data.link.id,
          name: result.data.link.name,
        },
        {
          roomIds: result.data.roomIds,
          fromDocumentId: result.data.fromDocumentId,
          toDocumentId: result.data.toDocumentId,
          fromDocumentName: result.data.fromDocumentName,
          toDocumentName: result.data.toDocumentName,
          childCount: result.data.childCount,
        },
      );

      return {
        success: true,
        data: {
          linkId: result.data.link.id,
          documentId: result.data.toDocumentId,
          documentName: result.data.toDocumentName,
          fromDocumentId: result.data.fromDocumentId,
          childCount: result.data.childCount,
        },
      };
    } catch (error) {
      console.error("Failed to retarget link document:", error);
      return {
        success: false,
        error: publicErrorMessage(
          error,
          translate(m.failedRetargetLinkDocument),
          "link:retarget",
        ),
      };
    }
  },
  { minRole: "member" },
);
