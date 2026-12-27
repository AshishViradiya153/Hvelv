import "server-only";

import { and, count, db, eq, isNull } from "@hvelv/db";
import { LinkInvitationCampaign, View } from "@hvelv/db/schema";

import type { LinkPage } from "@/features/content/server/links/linkPage";
import { assertDocumentAccess } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import {
  getNodeDataRoomId,
  roomVisibleToActor,
  toRoomVisibilityActor,
} from "@/lib/api/roomExclusion";
import { LINK_TYPE } from "@/lib/constants/linkTypes";

export interface LinkPageOptions {
  linkId: string;
  organizationId: string;
  viewer?:
    | {
        userId: string;
        scope: "ALL" | "SHARED";
      }
    | undefined;
}

function viewCountWhere(
  linkId: string,
  organizationId: string,
  linkType: string,
) {
  const scoped = [
    eq(View.linkId, linkId),
    eq(View.organizationId, organizationId),
    eq(View.isArchived, false),
  ];

  if (linkType === LINK_TYPE.DATAROOM_LINK) {
    return and(
      ...scoped,
      eq(View.viewType, "DATAROOM_VIEW"),
      isNull(View.documentId),
    );
  }

  return and(...scoped);
}

export async function getLinkPage(
  params: LinkPageOptions,
): Promise<LinkPage | null> {
  const { linkId, organizationId } = params;

  const row = await db.query.Link.findFirst({
    columns: {
      id: true,
      name: true,
      description: true,
      key: true,
      domainId: true,
      linkType: true,
      expiresAt: true,
      emailProtected: true,
      emailAuthenticated: true,
      allowDownload: true,
      allowList: true,
      denyList: true,
      enableScreenshotProtection: true,
      enableScreenFencing: true,
      enableWatermark: true,
      enableAgreement: true,
      enableEmbed: true,
      enableNotification: true,
      isActive: true,
      isArchived: true,
      createdAt: true,
      updatedAt: true,
      documentId: true,
      dataRoomId: true,
      fileRequestNodeId: true,
      fileRequestDataRoomNodeId: true,
      groupId: true,
      audienceType: true,
      password: true,
    },
    where: { id: linkId, organizationId },
    with: {
      document_documentId: {
        columns: {
          id: true,
          name: true,
          type: true,
          contentType: true,
          downloadOnly: true,
        },
      },
      dataRoom: {
        columns: {
          id: true,
          name: true,
        },
      },
      ViewerGroup: {
        columns: {
          id: true,
          name: true,
        },
      },
      Domain: {
        columns: {
          slug: true,
        },
      },
      LinkTags: {
        with: {
          Tag: {
            columns: {
              id: true,
              name: true,
              color: true,
            },
          },
        },
      },
    },
  });

  if (!row) return null;
  if (
    row.dataRoomId &&
    params.viewer &&
    !(await roomVisibleToActor(
      row.dataRoomId,
      toRoomVisibilityActor(params.viewer),
    ))
  ) {
    return null;
  }
  // destination folder's links (mirrors getLink/loadLink).
  if (!row.dataRoomId && !row.documentId && !row.fileRequestDataRoomNodeId) {
    if (!row.fileRequestNodeId) return null;
    const destination = await db.query.node.findFirst({
      columns: { ownerId: true },
      where: { id: row.fileRequestNodeId, organizationId },
    });
    if (!destination || destination.ownerId !== params.viewer?.userId) {
      return null;
    }
  }
  // Room collect links: destination room must be visible to the viewer.
  if (
    !row.dataRoomId &&
    !row.documentId &&
    row.fileRequestDataRoomNodeId &&
    params.viewer
  ) {
    const targetRoomId = await getNodeDataRoomId(row.fileRequestDataRoomNodeId);
    if (
      targetRoomId &&
      !(await roomVisibleToActor(
        targetRoomId,
        toRoomVisibilityActor(params.viewer),
      ))
    ) {
      return null;
    }
  }
  if (row.documentId && !row.dataRoomId && params.viewer) {
    try {
      await assertDocumentAccess(organizationId, row.documentId, {
        userId: params.viewer.userId,
        scope: params.viewer.scope,
      });
    } catch (error) {
      if (!(error instanceof ApiError && error.code === "not_found")) {
        throw error;
      }
      return null;
    }
  }

  const [viewCount, invitationCount] = await Promise.all([
    db
      .select({ count: count(View.id) })
      .from(View)
      .where(viewCountWhere(linkId, organizationId, row.linkType))
      .then((rows) => rows[0]?.count ?? 0),
    db
      .select({ count: count(LinkInvitationCampaign.id) })
      .from(LinkInvitationCampaign)
      .where(
        and(
          eq(LinkInvitationCampaign.linkId, linkId),
          eq(LinkInvitationCampaign.organizationId, organizationId),
        ),
      )
      .then((rows) => rows[0]?.count ?? 0),
  ]);

  const document = row.document_documentId
    ? {
        id: row.document_documentId.id,
        name: row.document_documentId.name,
        type: row.document_documentId.type,
        contentType: row.document_documentId.contentType,
        downloadOnly: row.document_documentId.downloadOnly,
      }
    : null;

  const dataroom = row.dataRoom
    ? { id: row.dataRoom.id, name: row.dataRoom.name }
    : null;

  const group = row.ViewerGroup
    ? { id: row.ViewerGroup.id, name: row.ViewerGroup.name }
    : null;

  const domainSlug = row.Domain?.slug ?? null;

  return {
    id: row.id,
    name: row.name,
    description: row.description,
    key: row.key,
    domainId: row.domainId,
    domain: domainSlug ? { slug: domainSlug } : null,
    linkType: row.linkType,
    expiresAt: row.expiresAt,
    emailProtected: row.emailProtected,
    emailAuthenticated: row.emailAuthenticated,
    allowDownload: row.allowDownload,
    hasPassword: Boolean(row.password),
    enableScreenshotProtection: row.enableScreenshotProtection,
    enableScreenFencing: row.enableScreenFencing,
    enableWatermark: row.enableWatermark,
    enableAgreement: row.enableAgreement,
    enableEmbed: row.enableEmbed,
    enableNotification: row.enableNotification,
    isActive: row.isActive,
    isArchived: row.isArchived,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    documentId: row.documentId,
    dataRoomId: row.dataRoomId,
    groupId: row.groupId,
    audienceType: row.audienceType,
    document,
    dataroom,
    group,
    tags: row.LinkTags.map((linkTag) => ({
      id: linkTag.Tag.id,
      name: linkTag.Tag.name,
      color: linkTag.Tag.color,
    })),
    allowList: row.allowList ?? [],
    denyList: row.denyList ?? [],
    allowListCount: (row.allowList ?? []).length,
    denyListCount: (row.denyList ?? []).length,
    _count: {
      views: Number(viewCount),
      invitationCampaigns: Number(invitationCount),
    },
  };
}
