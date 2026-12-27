import { db, type MemberRole } from "@hvelv/db";

import { contentScopeForRole } from "@/features/auth/shared/roles";
import { featureAllowed } from "@/features/billing/server/assertPlanLimit";
import { retargetLinkDocumentCore as retargetLinkDocumentTxCore } from "@/features/links/server/retargetLinkDocument";
import { auditDocLinkRetarget } from "@/lib/audit/dataroomAdminAudit";

import "server-only";

import { NextRequest } from "next/server";

import { retargetLinkDocumentSchema } from "@hvelv/shared/api/schemas/v1-writes";

import { ApiError } from "@/lib/api/errors";
import type { RouteParams } from "@/lib/api/routeParams";
import { readJsonBody } from "@/lib/api/utils";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

import { toLinkJson } from "../handlers";

interface LinkRouteParams extends RouteParams {
  linkId: string;
}

export interface RetargetArgs {
  organizationId: string;
  userId: string;
  role: MemberRole;
  linkIds: string[] | null;
  dataroomIds: string[] | null;
  auditUser: { id: string; name: string | null; email: string };
}

export async function retargetLinkDocumentCore(
  request: NextRequest,
  args: RetargetArgs,
  params: LinkRouteParams,
) {
  const body = await readJsonBody(request);
  const data = retargetLinkDocumentSchema.parse(body);
  const organizationId = args.organizationId;

  if (!(await featureAllowed(organizationId, "linkRetarget"))) {
    throw new ApiError({
      code: "forbidden",
      message:
        "Changing the link document requires Business or higher. Upgrade to continue.",
    });
  }

  const result = await db.transaction((tx) =>
    retargetLinkDocumentTxCore(tx, {
      linkId: params.linkId,
      organizationId,
      documentId: data.document_id,
      userId: args.userId,
      scope: contentScopeForRole(args.role),
      linkIds: args.linkIds,
      dataroomIds: args.dataroomIds,
    }),
  );

  if (!result.ok) {
    switch (result.error.code) {
      case "link_not_found":
      case "document_not_found":
      case "document_inaccessible":
      case "document_deleted":
        throw new ApiError({
          code: "not_found",
          message:
            result.error.code === "link_not_found"
              ? "Link not found"
              : "Document not found",
        });
      case "key_conflict":
        throw new ApiError({
          code: "conflict",
          message:
            "That URL slug is already in use on the default domain. Free it up or duplicate the link instead.",
        });
      case "unsupported_link_type":
        throw new ApiError({
          code: "bad_request",
          message: "Only document links can change their document",
        });
      case "link_archived":
        throw new ApiError({
          code: "bad_request",
          message: "Unarchive the link before changing its document",
        });
      case "same_document":
        throw new ApiError({
          code: "bad_request",
          message: "That document is already linked",
        });
      case "document_archived":
        throw new ApiError({
          code: "bad_request",
          message: "That document is archived",
        });
      case "agreement_document_not_allowed":
        throw new ApiError({
          code: "bad_request",
          message: "Agreements cannot be used as link content",
        });
      case "failed":
      default:
        throw new ApiError({
          code: "bad_request",
          message: "Unable to change link document",
        });
    }
  }

  enqueueWebhooks(organizationId, result.data.dispatch);

  auditDocLinkRetarget(
    organizationId,
    args.auditUser,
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
    ...toLinkJson(result.data.link),
    previous_document_id: result.data.fromDocumentId,
    cascaded_child_count: result.data.childCount,
    related_dataroom_ids: result.data.roomIds,
  };
}
