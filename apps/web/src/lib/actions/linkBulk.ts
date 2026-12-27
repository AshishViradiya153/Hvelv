"use server";

import type { z } from "zod";

import { db } from "@hvelv/db";
import { PUBLIC_APP_URL } from "@hvelv/shared/lib/brand";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import { featureAllowed } from "@/features/billing/server/assertPlanLimit";
import { getLinkPreset } from "@/features/content/server/queries/links/linkPreset";
import {
  actionRoomActor,
  dataroomOrgAccessError,
  dataroomWritableError,
} from "@/features/datarooms/server/rooms/orgAccess";
import { createLinkInTx } from "@/features/links/server/core/createLinkRecord";
import { assertLinkProtectionPermission } from "@/features/links/server/links.service";
import {
  applyDocOverrides,
  defaultLinkPreset,
  mergeFileRequestRow,
  mergeRow,
  type CreatedLink,
  type FailedRow,
} from "@/features/links/shared/bulk/bulkCreateLinkMapper";
import { bulkLinksSchema } from "@/features/links/shared/bulk/bulkLinksActionSchema";
import { getLinkCreateContext } from "@/features/links/shared/core/linkCreateContext";
import { buildViewerLinkUrl } from "@/features/links/shared/viewerUrl";
import { validateFileRequestDest } from "@/features/sharing/server/file-requests/destination/folders/validateDest";
import { isDocumentAccessible } from "@/lib/api/documentOwnership";
import { publicErrorMessage } from "@/lib/api/errors";
import { mapWithConcurrency } from "@/lib/async/mapWithConcurrency";
import { auditLink, LINK_ACT } from "@/lib/audit/dataroomAdminAudit";
import { defined } from "@/lib/defined";
import { linkActionMessages } from "@/lib/i18n/linkActionMessages";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

type BulkLinksInput = z.infer<typeof bulkLinksSchema> & Record<string, unknown>;
interface BulkLinks {
  created: CreatedLink[];
  failed: FailedRow[];
}
export const bulkLinks = withActionAuthAndOrg<BulkLinksInput, BulkLinks>(
  async (
    context: OrgActionContext,
    params: BulkLinksInput,
  ): Promise<ActionOutcome<BulkLinks>> => {
    const translate = await serverMsgTranslator();
    const m = linkActionMessages;
    const {
      documentId,
      dataRoomId,
      groupId,
      presetId,
      rows,
      documentDownloadOnly,
      fileRequestMode,
      fileRequestNodeId,
      fileRequestDataRoomId,
      fileRequestDataRoomNodeId,
    } = params;
    const finalOrganizationId = context.organization.id;
    const isCollect = Boolean(fileRequestMode);
    if (!isCollect && !documentId && !dataRoomId) {
      return {
        success: false,
        error: "Document or dataroom is required",
      };
    }
    if (documentId && dataRoomId) {
      return {
        success: false,
        error: "Provide either a document or a dataroom, not both",
      };
    }
    if (!rows.length) {
      return { success: false, error: "No rows to create" };
    }
    let collectDestination: {
      fileRequestDataRoomId: string | null;
      fileRequestNodeId: string | null;
      fileRequestDataRoomNodeId: string | null;
    } | null = null;
    if (isCollect) {
      const destinationResult = await validateFileRequestDest(
        finalOrganizationId,
        {
          fileRequestNodeId: fileRequestNodeId ?? null,
          fileRequestDataRoomId: fileRequestDataRoomId ?? null,
          fileRequestDataRoomNodeId: fileRequestDataRoomNodeId ?? null,
        },
        {
          collectDestinationBoth: translate(m.collectDestinationBoth),
          selectRoomRequired: translate(m.selectRoomRequired),
          dataRoomNotFound: translate(m.dataRoomNotFound),
          folderNotInSelectedDataRoom: translate(m.folderNotInSelectedDataRoom),
          folderNotFound: translate(m.folderNotFound),
        },
      );
      if (!destinationResult.success) {
        return { success: false, error: destinationResult.error };
      }
      collectDestination = destinationResult.destination;
    }
    const requestedPreset = presetId
      ? await getLinkPreset({
          linkPresetId: presetId,
          organizationId: finalOrganizationId,
        })
      : null;
    if (!requestedPreset && presetId) {
      return { success: false, error: "Link preset not found" };
    }
    // No explicit preset: inherit the org default when one is set.
    let orgDefaultPreset: typeof requestedPreset = null;
    if (!presetId) {
      const orgDefault = await db.query.LinkPreset.findFirst({
        columns: { id: true },
        where: { organizationId: finalOrganizationId, isDefault: true },
      });
      if (orgDefault) {
        orgDefaultPreset = await getLinkPreset({
          linkPresetId: orgDefault.id,
          organizationId: finalOrganizationId,
        });
      }
    }
    const preset =
      requestedPreset ??
      orgDefaultPreset ??
      defaultLinkPreset({ documentDownloadOnly }, translate);
    const savedPreset = requestedPreset ?? orgDefaultPreset;
    const presetPasswordHash = savedPreset?.enablePassword
      ? (
          await db.query.LinkPreset.findFirst({
            columns: { password: true },
            where: {
              id: savedPreset.id,
              organizationId: finalOrganizationId,
            },
          })
        )?.password || null
      : null;
    let documentType: string | null = null;
    let serverDocumentDownloadOnly = false;
    if (!isCollect && documentId) {
      const doc = await db.query.document.findFirst({
        columns: {
          id: true,
          type: true,
          ownerId: true,
          downloadOnly: true,
        },
        where: {
          id: documentId,
          organizationId: finalOrganizationId,
          status: "active",
        },
      });
      if (!doc) {
        return { success: false, error: translate(m.documentNotFoundOrDenied) };
      }
      const canAccessDocument = await isDocumentAccessible({
        organizationId: finalOrganizationId,
        documentId,
        userId: context.user.id,
        scope: contentScopeForRole(context.role),
        document: {
          ownerId: doc.ownerId,
        },
      });
      if (!canAccessDocument) {
        return { success: false, error: translate(m.documentNotFoundOrDenied) };
      }
      documentType = doc.type;
      serverDocumentDownloadOnly = doc.downloadOnly;
    }
    // Server-derived flag is authoritative when a document was fetched;
    // the client-supplied value is only a hint for room-only bulks.
    const effectiveDocumentDownloadOnly = documentId
      ? serverDocumentDownloadOnly
      : documentDownloadOnly;
    if (!isCollect && dataRoomId) {
      const roomError = await dataroomOrgAccessError(
        dataRoomId,
        finalOrganizationId,
        actionRoomActor(context),
      );
      if (roomError) {
        return { success: false, error: translate(m.dataRoomNotFoundOrDenied) };
      }
      // Archived rooms reject link creation up front (not per-row).
      const writableError = await dataroomWritableError(
        dataRoomId,
        finalOrganizationId,
        actionRoomActor(context),
      );
      if (writableError) {
        return { success: false, error: writableError };
      }
    }
    const [canManageUploads, canDocumentSearch, canCollectUploads] =
      await Promise.all([
        featureAllowed(finalOrganizationId, "viewerManagedUploads"),
        featureAllowed(finalOrganizationId, "documentSearch"),
        featureAllowed(finalOrganizationId, "collect"),
      ]);
    const planFeatures = {
      viewerManagedUploads: canManageUploads,
      documentSearch: canDocumentSearch,
      collectUploads: canCollectUploads,
    };
    const created: CreatedLink[] = [];
    const failed: FailedRow[] = [];
    // One after() per request: each adds a 'close' listener to the response.
    const dispatches: Dispatch[] = [];
    // Rows are independent transactions: bounded concurrency cuts latency
    // without exhausting connections (order is preserved).
    const BULK_LINK_CONCURRENCY = 8;
    const outcomes = await mapWithConcurrency(
      rows,
      BULK_LINK_CONCURRENCY,
      async (row) => {
        try {
          let merged = isCollect
            ? mergeFileRequestRow(preset, row, defined(collectDestination))
            : mergeRow(preset, row, {
                documentId: documentId ?? undefined,
                dataRoomId: dataRoomId ?? undefined,
                groupId: groupId ?? undefined,
                documentDownloadOnly: effectiveDocumentDownloadOnly,
              });
          if (!isCollect) {
            merged = applyDocOverrides(
              merged,
              getLinkCreateContext({
                documentType,
                documentDownloadOnly: effectiveDocumentDownloadOnly,
                isDataroom: Boolean(dataRoomId),
              }),
            );
          }
          const withPassword =
            presetPasswordHash && !row.password?.trim()
              ? {
                  ...merged,
                  enablePassword: true,
                  passwordHash: presetPasswordHash,
                }
              : merged;
          const input =
            effectiveDocumentDownloadOnly && !isCollect
              ? { ...withPassword, allowDownload: true }
              : withPassword;
          assertLinkProtectionPermission(
            { role: context.role },
            {
              ...input,
              password:
                input.password ??
                (presetPasswordHash ? presetPasswordHash : undefined),
            },
            "create",
          );
          const result = await db.transaction((tx) =>
            createLinkInTx(tx, input, {
              organizationId: finalOrganizationId,
              documentType,
              documentDownloadOnly: effectiveDocumentDownloadOnly,
              userId: context.user.id,
              scope: contentScopeForRole(context.role),
              planFeatures,
            }),
          );
          if (result.dispatch) dispatches.push(result.dispatch);
          auditLink(
            finalOrganizationId,
            context.user,
            result.link,
            LINK_ACT.created,
          );
          return {
            ok: true as const,
            created: {
              rowIndex: row.rowIndex,
              id: result.link.id,
              name: result.link.name ?? "",
              url: buildViewerLinkUrl(
                {
                  id: result.link.id,
                  key: result.link.key,
                  domainSlug: null,
                },
                PUBLIC_APP_URL,
              ),
              recipient: row.allowList?.split(",")[0]?.trim() ?? "",
            },
          };
        } catch (error) {
          return {
            ok: false as const,
            failed: {
              rowIndex: row.rowIndex,
              error: publicErrorMessage(
                error,
                "Failed to create link",
                "linkBulk:create",
              ),
              name: row.name ?? "",
              recipient: row.allowList?.split(",")[0]?.trim() ?? "",
            },
          };
        }
      },
    );
    for (const outcome of outcomes) {
      if (outcome.ok) created.push(outcome.created);
      else failed.push(outcome.failed);
    }
    if (dispatches.length > 0) {
      enqueueWebhooks(finalOrganizationId, dispatches);
    }
    return {
      success: true,
      data: { created, failed },
    };
  },
  {
    minRole: "member",
    schema: bulkLinksSchema,
    actionId: "links.bulk",
  },
);
