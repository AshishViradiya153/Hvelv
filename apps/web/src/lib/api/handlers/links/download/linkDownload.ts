import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db, eq } from "@hvelv/db";

import { guardViewerLink } from "@/features/datarooms/server/rooms/archiveGate";
import { resolveDownloadVersion } from "@/features/documents/server/delivery/resolveDownloadVersion";
import { loadDocEnforcementFlags } from "@/features/sharing/server/permissions/nodePermWrite";
import { assertAgreementPlanAllowed } from "@/features/viewer/server/downloads/request/linkDownloadAccess";
import { assertViewerDownloadAsset } from "@/features/viewer/server/downloads/request/viewerDownloadAsset";
import { extractViewAssetToken } from "@/features/viewer/server/utils/tokens/viewAssetToken";
import { isViewSessionFresh } from "@/features/viewer/server/utils/tokens/viewSessionToken";
import { groupAccessStillValid } from "@/features/viewer/server/view/auth/gate/authorizeDataroomGroup";
import { assertLinkGroupAvailable } from "@/features/viewer/server/view/auth/gate/linkGroupAccess";
import { parseLinkDownload } from "@/features/viewer/server/view/schemas/linkDownloadSchema";
import { buildWatermarkViewer } from "@/features/viewer/server/view/watermarks/buildWatermarkViewer";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { readJsonBody, requestId } from "@/lib/api/utils";
import { isExternalDocumentType } from "@/lib/constants/fileTypes";
import { andAll } from "@/lib/db/sqlPredicates";
import { annotateUrl, fetchAnnotate } from "@/lib/storage/annotate";
import { attachmentHeaders } from "@/lib/storage/contentDisposition";
import {
  BROWSER_PRESIGN_TTL_SEC,
  getSignedDownloadUrl,
} from "@/lib/storage/signedUrl";
import { targetForVersionRow } from "@/lib/storage/versionKey";
import { validateWatermarkConfig } from "@/lib/utils/watermark/getWatermarkConfig";
import { detectOoxmlKind } from "@/lib/utils/watermark/ooxmlWatermark";
import { fileNameWithPdfExt } from "@/lib/utils/watermark/watermarkUtils";

import { checkAnnotatePdfResponse } from "./annotatePdfResponse";
import {
  queueDocDownloadedWebhook,
  trackDownloadSuccess,
} from "./downloadTracking";
import { assertViewLinkSession } from "./linkSessionGuards";
import { fetchWatermarkedOoxml } from "./watermarkedOoxml";

/** Every response here is a watermarked attachment or a presigned URL. */
const NO_STORE = "private, no-store";

async function handleLinkDownloadRequest(request: NextRequest) {
  try {
    await enforcePublicRateLimit({
      request,
      bucket: "links-download",
      limit: 30,
      windowSeconds: 60,
    });
    const parsed = parseLinkDownload(await readJsonBody(request));
    if (!parsed.ok) {
      throw new ApiError({ code: "bad_request", message: parsed.error });
    }
    const {
      linkId,
      viewId,
      documentId,
      assetToken: bodyAssetToken,
      downloadActionId,
      eventTime,
    } = parsed.data;
    if (!linkId || !viewId) {
      throw new ApiError({
        code: "bad_request",
        message: "linkId and viewId are required",
      });
    }
    // The body token was captured at page load and can expire mid-session.
    const cookieAssetToken = extractViewAssetToken(request, linkId);
    const assetToken = bodyAssetToken ?? cookieAssetToken ?? undefined;
    if (!assetToken) {
      throw new ApiError({
        code: "unauthorized",
        message: "assetToken is required",
      });
    }
    const linkRow = await db.query.Link.findFirst({
      columns: {
        id: true,
        linkType: true,
        allowDownload: true,
        expiresAt: true,
        isArchived: true,
        isActive: true,
        domainId: true,
        enableWatermark: true,
        watermarkConfigId: true,
        watermarkConfigJson: true,
        name: true,
        organizationId: true,
        audienceType: true,
        groupId: true,
        documentId: true,
        dataRoomId: true,
        enableAgreement: true,
        agreementDocumentId: true,
      },
      where: { id: linkId },
      with: {
        Domain: {
          columns: {
            id: true,
            archived: true,
            verified: true,
          },
        },
        watermarkConfig: {
          columns: {
            id: true,
            watermarkConfig: true,
          },
        },
        dataRoom: {
          columns: {
            isArchived: true,
          },
        },
      },
    });

    const link = linkRow
      ? {
          ...linkRow,
          domain: linkRow.Domain,
        }
      : null;

    if (!link) {
      throw new ApiError({
        code: "not_found",
        message: "Link not found",
      });
    }

    // Uniform 404s for every link-state failure, matching the view gate: the
    // guard runs before any check that could distinguish an unusable link.
    guardViewerLink({
      ...link,
      domain: link.domain ?? null,
      dataRoom: link.dataRoom ?? null,
    });

    await assertLinkGroupAvailable(link);

    // Minimal columns; `viewId` may be a DATAROOM_VIEW for dataroom docs.
    const view = await db.query.View.findFirst({
      columns: {
        id: true,
        linkId: true,
        viewedAt: true,
        viewerEmail: true,
        documentId: true,
        dataRoomId: true,
        organizationId: true,
        viewerId: true,
        viewType: true,
        verified: true,
        viewerName: true,
        dataRoomViewId: true,
      },
      where: { id: viewId, linkId, isArchived: false },
      with: {
        Viewer: { columns: { isInternal: true, verified: true } },
      },
    });

    if (!view) {
      throw new ApiError({
        code: "not_found",
        message: "View not found",
      });
    }
    assertViewLinkSession({ link, view });

    if (link.audienceType === "GROUP") {
      const stillAllowed = await groupAccessStillValid({
        audienceType: link.audienceType,
        groupId: link.groupId,
        viewerId: view.viewerId,
        organizationId: link.organizationId,
      });
      if (!stillAllowed) {
        throw new ApiError({
          code: "forbidden",
          message: "You don't have permission to access this content.",
        });
      }
    }

    if (
      (view.viewType === "DOCUMENT_VIEW" ||
        view.viewType === "FILE_REQUEST_VIEW") &&
      !view.documentId &&
      !documentId
    ) {
      throw new ApiError({
        code: "not_found",
        message: "Document not found in view",
      });
    }

    let finalDocumentId: string;
    if (link.linkType === "DATAROOM_LINK") {
      if (view.viewType === "DOCUMENT_VIEW" && view.documentId) {
        finalDocumentId = view.documentId;
        if (documentId && documentId !== view.documentId) {
          throw new ApiError({
            code: "forbidden",
            message: "Document does not match this view session",
          });
        }
      } else {
        finalDocumentId =
          documentId ?? view.documentId ?? link.documentId ?? "";
      }
    } else if (link.linkType === "FILE_REQUEST_LINK") {
      finalDocumentId = documentId ?? view.documentId ?? link.documentId ?? "";
    } else {
      const canonicalId = link.documentId ?? view.documentId;
      if (!canonicalId) {
        throw new ApiError({
          code: "not_found",
          message: "Document not found",
        });
      }
      if (documentId && documentId !== canonicalId) {
        throw new ApiError({
          code: "forbidden",
          message: "Document does not match this link",
        });
      }
      finalDocumentId = canonicalId;
    }

    if (!finalDocumentId) {
      throw new ApiError({
        code: "not_found",
        message: "Document not found",
      });
    }

    // Fetch documentResult directly (not via the view join); narrowed const captured for the closure below.
    const placementDataRoomId =
      link.dataRoomId && view.dataRoomId ? link.dataRoomId : null;
    const [resolved, roomPlacementRow] = await Promise.all([
      resolveDownloadVersion({
        documentId: finalDocumentId,
        organizationId: link.organizationId,
      }),
      placementDataRoomId
        ? db.query.node.findFirst({
            columns: { id: true },
            where: {
              RAW: (t) =>
                andAll(
                  eq(t.documentId, finalDocumentId),
                  eq(t.dataRoomId, placementDataRoomId),
                  eq(t.spaceType, "DATAROOM"),
                  eq(t.nodeType, "DOCUMENT"),
                  eq(t.status, "active"),
                ),
            },
          })
        : Promise.resolve(null),
    ]);

    const documentResult = resolved.document;
    const documentVersion = resolved.version;
    const roomPlacementResult = roomPlacementRow;

    if (documentResult.organizationId !== link.organizationId) {
      // Out-of-org documents are "not found" — never reveal cross-tenant existence.
      throw new ApiError({
        code: "not_found",
        message: "Document not found",
      });
    }

    if (documentResult.status !== "active" || documentResult.deletedAt) {
      throw new ApiError({
        code: "not_found",
        message: "Document not found",
      });
    }

    if (link.linkType === "FILE_REQUEST_LINK") {
      const belongsToLink = documentResult.sourceLinkId === link.id;
      const belongsToViewer =
        view.verified &&
        view.viewerId != null &&
        documentResult.uploadedByViewerId === view.viewerId;
      if (!belongsToLink || !belongsToViewer) {
        throw new ApiError({
          code: "not_found",
          message: "Document not found",
        });
      }
    }

    if (
      link.linkType === "DATAROOM_LINK" &&
      link.dataRoomId &&
      view.dataRoomId
    ) {
      if (!roomPlacementResult) {
        throw new ApiError({
          code: "forbidden",
          message: "Document is not in this dataroom",
        });
      }
    }

    // Dataroom download permission precedence: per-link → group → sparse link.allowDownload
    let canDownload = false;

    if (link.linkType === "DATAROOM_LINK") {
      // A dataroom link always points at a dataroom; fail closed otherwise.
      const dataRoomId = link.dataRoomId;
      if (!dataRoomId) {
        throw new ApiError({
          code: "not_found",
          message: "Dataroom not found",
        });
      }
      const effectiveGroupId =
        link.audienceType === "GROUP" && link.groupId
          ? link.groupId
          : undefined;

      const enforcement = await loadDocEnforcementFlags(db, {
        dataRoomId,
        documentId: finalDocumentId,
        linkId,
        audienceType: link.audienceType,
        groupId: effectiveGroupId ?? null,
        linkAllowDownload: link.allowDownload === true,
        downloadOnly: documentResult.downloadOnly ?? false,
      });

      if (!enforcement.placed) {
        throw new ApiError({
          code: "forbidden",
          message: "You don't have permission to access this content.",
        });
      }

      const effective = enforcement.effective;

      if (!effective.canView) {
        throw new ApiError({
          code: "forbidden",
          message: "You don't have permission to access this content.",
        });
      }
      canDownload = effective.canDownload;
    } else {
      canDownload = link.allowDownload ?? false;
    }

    if (!canDownload) {
      throw new ApiError({
        code: "forbidden",
        message: "Download not allowed",
      });
    }

    if (!isViewSessionFresh(view.viewedAt)) {
      throw new ApiError({
        code: "forbidden",
        message: "View session has expired",
      });
    }

    await assertAgreementPlanAllowed(link, link.organizationId);

    await assertViewerDownloadAsset({
      linkId,
      organizationId: link.organizationId,
      viewId,
      assetToken,
      fallbackAssetToken: cookieAssetToken,
      expectedVersionId: documentVersion.id,
    });

    if (isExternalDocumentType(documentVersion.type)) {
      throw new ApiError({
        code: "forbidden",
        message: `${documentVersion.type === "notion" ? "Notion" : "Link"} documents cannot be downloaded`,
      });
    }

    const isRoomLanding =
      link.linkType === "DATAROOM_LINK" &&
      view.viewType === "DATAROOM_VIEW" &&
      !view.documentId;

    // Analytics/downloadedAt fire once the file is prepared and served (external viewer links; preserve-first).
    const tracking = {
      request,
      viewId,
      downloadActionId,
      eventTime,
      versionNumber: documentVersion.versionNumber,
      finalDocumentId,
      isRoomLanding,
      view,
      link,
      document: documentResult,
    };

    let filePath: string | null = null;

    if (documentVersion.type === "video" || documentVersion.type === "audio") {
      filePath =
        documentVersion.transcodedFilePath || documentVersion.originalFilePath;
    } else {
      filePath = documentVersion.originalFilePath;
    }

    if (!filePath) {
      throw new ApiError({
        code: "not_found",
        message: "File not found",
      });
    }

    if (documentVersion.storageType !== "S3_PATH") {
      throw new ApiError({
        code: "bad_request",
        message: "File storage type not supported for download",
      });
    }

    const linkSignedS3Options =
      documentResult.organizationId === link.organizationId &&
      documentResult.organization
        ? {
            orgMetadata: documentResult.organization.metadata ?? null,
          }
        : undefined;

    const stampedTarget = targetForVersionRow(documentVersion);
    const downloadUrl = await getSignedDownloadUrl(
      filePath,
      documentResult.organizationId,
      BROWSER_PRESIGN_TTL_SEC,
      {
        ...linkSignedS3Options,
        // Stamped target wins: bytes may live in a previous destination.
        ...(stampedTarget ? { target: stampedTarget } : {}),
        // Attachment for every file — clean bytes stream straight from storage; headers-only change.
        asAttachment: {
          filename: documentResult.name,
        },
      },
    );

    // Stamp proven identity only (verified Viewer row), never the claimed
    // gate email — mirrors authorizeAssetRequest's watermark rule.
    const provenStampEmail =
      view.verified && view.viewerId
        ? ((
            await db.query.Viewer.findFirst({
              columns: { email: true },
              where: { id: view.viewerId, organizationId: link.organizationId },
            })
          )?.email ?? null)
        : null;
    const buildViewerStamp = (
      watermarkConfig: ReturnType<typeof validateWatermarkConfig>,
    ) =>
      buildWatermarkViewer(request, linkId, link.name, watermarkConfig.text, {
        organizationId: link.organizationId,
        expiresAt: link.expiresAt,
        email: provenStampEmail,
      });

    if (
      documentVersion.type === "pdf" &&
      link.enableWatermark &&
      (link.watermarkConfig || link.watermarkConfigJson)
    ) {
      const watermarkConfig = validateWatermarkConfig(link);

      // `applyOn: "view"` means downloads must stay clean.
      if (watermarkConfig.applyOn !== "view") {
        const viewerStamp = await buildViewerStamp(watermarkConfig);

        try {
          const response = await fetchAnnotate({
            url: downloadUrl,
            numPages: documentVersion.pageCount || 1,
            watermarkConfig,
            originalFileName: documentResult.name,
            viewerStamp,
            fileType: "pdf",
          });

          if (!response.ok) {
            // Upstream errors can name internal hosts; log them, return a fixed message.
            let upstream = "";
            try {
              upstream = await response.text();
            } catch {
              upstream = "";
            }
            console.error(
              `[download] Watermarking service failed with ${response.status}: ${upstream}`,
            );

            throw new ApiError({
              code: "internal_server_error",
              message: "Error downloading watermarked file",
            });
          }

          // Content type can lie: require PDF magic bytes before streaming.
          const pdfBody = await checkAnnotatePdfResponse(response);
          if (!pdfBody.ok) {
            // The endpoint address is internal: log it, never return it.
            console.error(
              `[download] Watermarking service answered ${pdfBody.contentType ?? "no content type"} instead of a valid PDF (endpoint: ${annotateUrl()})`,
            );
            throw new ApiError({
              code: "internal_server_error",
              message:
                pdfBody.reason === "empty"
                  ? "Watermarking service returned an empty response."
                  : "Watermarking service returned an invalid response.",
            });
          }

          queueDocDownloadedWebhook(tracking);
          await trackDownloadSuccess(tracking);

          const baseFileName =
            documentVersion.originalFileName ?? documentResult.name;
          const filename = fileNameWithPdfExt(baseFileName);

          return new NextResponse(pdfBody.body, {
            headers: attachmentHeaders("application/pdf", filename, NO_STORE),
          });
        } catch (error) {
          if (error instanceof ApiError) {
            throw error;
          }

          console.error(
            "Error calling annotate-documentResult endpoint:",
            error,
          );
          throw new ApiError({
            code: "internal_server_error",
            message:
              "Watermarking service is not available. Please contact support.",
          });
        }
      }
    }

    const ooxmlKind = link.enableWatermark
      ? detectOoxmlKind({
          type: documentVersion.type,
          contentType: documentVersion.contentType,
        })
      : null;
    if (ooxmlKind) {
      const watermarkConfig = validateWatermarkConfig(link);

      // `applyOn: "view"` means downloads must stay clean.
      if (watermarkConfig.applyOn !== "view") {
        const viewerStamp = await buildViewerStamp(watermarkConfig);

        try {
          const watermarked = await fetchWatermarkedOoxml({
            downloadUrl,
            kind: ooxmlKind,
            watermarkConfig,
            viewerStamp,
          });

          queueDocDownloadedWebhook(tracking);
          await trackDownloadSuccess(tracking);

          const contentType =
            documentVersion.contentType ||
            (ooxmlKind === "pptx"
              ? "application/vnd.openxmlformats-officedocument.presentationml.presentation"
              : "application/vnd.openxmlformats-officedocument.wordprocessingml.document");

          return new NextResponse(watermarked as BodyInit, {
            headers: attachmentHeaders(
              contentType,
              documentVersion.originalFileName ?? documentResult.name,
              NO_STORE,
              watermarked.byteLength,
            ),
          });
        } catch (error) {
          if (error instanceof ApiError) {
            throw error;
          }
          console.error("Error watermarking Office document:", error);
          throw new ApiError({
            code: "internal_server_error",
            message:
              "Watermarking service is not available. Please contact support.",
          });
        }
      }
    }

    if (
      !ooxmlKind &&
      link.enableWatermark &&
      (documentVersion.type === "docs" || documentVersion.type === "slides")
    ) {
      // Binary docs can't carry a watermark — fail closed, never serve them clean.
      const watermarkConfig = validateWatermarkConfig(link);
      if (watermarkConfig.applyOn !== "view") {
        throw new ApiError({
          code: "bad_request",
          message:
            "This file type can't be watermarked. Please contact the owner who shared this link.",
        });
      }
    }

    if (
      documentVersion.type === "image" &&
      link.enableWatermark &&
      (link.watermarkConfig || link.watermarkConfigJson)
    ) {
      const watermarkConfig = validateWatermarkConfig(link);

      // `applyOn: "view"` means downloads must stay clean.
      if (watermarkConfig.applyOn !== "view") {
        const viewerStamp = await buildViewerStamp(watermarkConfig);

        try {
          const response = await fetchAnnotate({
            url: downloadUrl,
            watermarkConfig,
            originalFileName: documentResult.name,
            viewerStamp,
            fileType: "image",
          });

          if (!response.ok) {
            let upstream = "";
            try {
              upstream = await response.text();
            } catch {
              upstream = "";
            }
            console.error(
              `[download] Watermarking image service failed with ${response.status}: ${upstream}`,
            );

            throw new ApiError({
              code: "internal_server_error",
              message: "Error downloading watermarked image",
            });
          }

          const responseContentType = response.headers.get("content-type");
          if (!responseContentType?.startsWith("image/")) {
            let errorDetails = "Unknown error";
            try {
              const errorText = await response.text();
              if (
                errorText.includes("<html") ||
                errorText.includes("<!DOCTYPE")
              ) {
                errorDetails = "Received an HTML page instead of an image";
              } else {
                errorDetails = `Received ${responseContentType || "unknown content type"} instead of image`;
              }
            } catch {
              errorDetails = `Received ${responseContentType || "unknown content type"} instead of image`;
            }
            // The endpoint address is internal: log it, never return it.
            console.error(
              `[download] Watermarking service answered ${responseContentType ?? "no content type"} instead of an image (endpoint: ${annotateUrl()})`,
            );

            throw new ApiError({
              code: "internal_server_error",
              message: `Watermarking service returned invalid response: ${errorDetails}`,
            });
          }

          // Pass the annotate service's buffer straight through — no re-buffering here.
          if (!response.body) {
            throw new ApiError({
              code: "internal_server_error",
              message: "Watermarking service returned an empty response.",
            });
          }

          queueDocDownloadedWebhook(tracking);
          await trackDownloadSuccess(tracking);

          const contentType =
            responseContentType || documentVersion.contentType || "image/png";

          return new NextResponse(response.body, {
            headers: attachmentHeaders(
              contentType,
              documentVersion.originalFileName ?? documentResult.name,
              NO_STORE,
            ),
          });
        } catch (error) {
          if (error instanceof ApiError) {
            throw error;
          }

          console.error(
            "Error calling annotate-documentResult endpoint for image:",
            error,
          );
          throw new ApiError({
            code: "internal_server_error",
            message:
              "Watermarking service is not available. Please contact support.",
          });
        }
      }
    }

    // Fail closed: every watermarkable type returned above, so reaching
    // here with download watermarking on means this file type cannot be
    // stamped — never serve it clean.
    if (link.enableWatermark) {
      const watermarkConfig = validateWatermarkConfig(link);
      if (watermarkConfig.applyOn !== "view") {
        throw new ApiError({
          code: "bad_request",
          message:
            "This file type can't be watermarked. Please contact the owner who shared this link.",
        });
      }
    }

    // Nothing is buffered here — the client streams the object from S3.
    queueDocDownloadedWebhook(tracking);
    await trackDownloadSuccess(tracking);
    // `downloadUrl` is a bearer credential: never let it sit in a cache.
    return NextResponse.json(
      {
        downloadUrl,
        fileName: documentResult.name,
        directDownload: true,
      },
      { headers: { "Cache-Control": NO_STORE } },
    );
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}

export { handleLinkDownloadRequest };
