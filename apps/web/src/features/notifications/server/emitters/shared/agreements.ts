import "server-only";

import { db } from "@hvelv/db";

import { featureAllowed } from "@/features/billing/server";
import { plain, ref } from "@/features/notifications/server/emitters/text";
import { notifyUsers } from "@/features/notifications/server/notify";
import { encodeBody } from "@/features/notifications/shared/bodies";
import {
  resolveLinkAudience,
  resolveViewActor,
} from "@/lib/emails/notifyRecipients";
import { getOrgDocDetailUrl } from "@/lib/utils/routes/orgDocumentsRoutes";

export interface AgreementAcceptedEmit {
  organizationId: string;
  linkId: string;
  viewId: string;
  agreementDocumentId: string;
  dataRoomId?: string | null | undefined;
  viewerId?: string | null | undefined;
  viewerEmail?: string | null | undefined;
  viewerName?: string | null | undefined;
}

/** One in-app row per accepted view; SSR/client double-fires converge. */
export async function notifyAgreementAccepted(
  input: AgreementAcceptedEmit,
): Promise<void> {
  // Same plan gate as view emissions: downgraded orgs get no link alerts.
  if (!(await featureAllowed(input.organizationId, "linkNotify"))) return;
  const link = await db.query.Link.findFirst({
    columns: { name: true, dataRoomId: true, enableNotification: true },
    where: { id: input.linkId, organizationId: input.organizationId },
    with: {
      Organization: { columns: { slug: true } },
      dataRoom: { columns: { name: true } },
      document_agreementDocumentId: {
        columns: { name: true },
      },
    },
  });
  const agreementDoc = link?.document_agreementDocumentId ?? null;
  if (!link || !agreementDoc || !link.enableNotification) return;

  const recipients = await resolveLinkAudience(db, {
    organizationId: input.organizationId,
    linkId: input.linkId,
  });
  if (recipients.length === 0) return;

  const slug = link.Organization?.slug ?? input.organizationId;
  const dataRoomId = input.dataRoomId ?? link.dataRoomId ?? null;
  const viewerLabel =
    input.viewerName?.trim() || input.viewerEmail || "Someone";
  const documentName =
    agreementDoc.name.trim() || link.name?.trim() || "the agreement";
  const roomRefToken = link.dataRoom?.name
    ? ref(link.dataRoom.name, "room", dataRoomId ?? undefined)
    : null;

  await notifyUsers(db, {
    organizationId: input.organizationId,
    dataRoomId,
    kind: "AGREEMENT_ACCEPTED",
    userIds: recipients,
    body: roomRefToken
      ? encodeBody("agreementAcceptedRoom", {
          viewer: ref(viewerLabel, "viewer", input.viewerId),
          document: plain(documentName),
          room: roomRefToken,
        })
      : encodeBody("agreementAccepted", {
          viewer: ref(viewerLabel, "viewer", input.viewerId),
          document: plain(documentName),
        }),
    deepLink: getOrgDocDetailUrl(slug, input.agreementDocumentId, {
      tab: "activity",
      ...(dataRoomId ? { dataroomId: dataRoomId } : {}),
    }),
    actorUserId: await resolveViewActor(db, {
      organizationId: input.organizationId,
      viewerEmail: input.viewerEmail,
    }),
    subscriptionKey: `link-agreement:${input.linkId}`,
    dedupeKey: `agreement:accepted:${input.linkId}:${input.viewId}`,
  });
}
