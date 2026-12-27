import { defined } from "@/lib/defined";

import "server-only";

import { cookies, headers } from "next/headers";
import { after } from "next/server";

import { db } from "@hvelv/db";

import {
  recordAuditLog,
  recordViewMetadata,
} from "@/features/analytics/server";
import { emit, notifyDocumentViewed } from "@/features/notifications/server";
import { markViewed } from "@/features/sharing/server";
import {
  VIEW_ASSET_TTL_SEC,
  viewAssetCookieName,
} from "@/features/viewer/server/utils/tokens/viewAssetToken";
import {
  VIEW_SESSION_TTL_SEC,
  viewSessionCookieName,
} from "@/features/viewer/server/utils/tokens/viewSessionToken";
import {
  analyticsProofCookieMaxAge,
  analyticsProofCookieName,
  verifyAnalyticsProof,
} from "@/features/viewer/server/utils/tracking/analyticsProof";
import type { SsrLinkRow } from "@/features/viewer/server/view/flows/ssr/ssrDocumentViewTypes";
import { isPartitionedEmbedContext } from "@/lib/api/httpOnlyCookie";
import {
  docViewMessageKey,
  resolveNotifyEnabled,
} from "@/lib/emails/notifyLink";
import { sendDocViewedEmail } from "@/lib/emails/sendDocViewed";
import { isProduction } from "@/lib/env/envAccessors";
import { redis } from "@/lib/redis";
import { emitLinkView, linkViewEventArgs } from "@/lib/webhooks/emitOperations";

async function partitionedFromRequest(): Promise<boolean> {
  try {
    return isPartitionedEmbedContext(await headers());
  } catch {
    return false;
  }
}

export async function trySetAnalyticsProofCookie(token: string): Promise<void> {
  const verified = verifyAnalyticsProof(token);
  if (!verified.ok) return;
  try {
    const cookieStore = await cookies();
    const partitioned = await partitionedFromRequest();
    cookieStore.set(
      analyticsProofCookieName(verified.payload.linkId),
      token,
      partitioned
        ? {
            path: "/",
            httpOnly: true,
            secure: true,
            sameSite: "none" as const,
            partitioned: true,
            maxAge: analyticsProofCookieMaxAge(token),
          }
        : {
            path: "/",
            httpOnly: true,
            secure: isProduction(),
            sameSite: "lax" as const,
            maxAge: analyticsProofCookieMaxAge(token),
          },
    );
  } catch {
    // RSC may disallow Set-Cookie; in-memory proof still covers this session.
  }
}
export async function trySetViewAssetCookie(
  token: string,
  linkId: string,
): Promise<void> {
  try {
    const cookieStore = await cookies();
    const partitioned = await partitionedFromRequest();
    cookieStore.set(
      viewAssetCookieName(linkId),
      token,
      partitioned
        ? {
            path: "/",
            httpOnly: true,
            secure: true,
            sameSite: "none" as const,
            partitioned: true,
            maxAge: VIEW_ASSET_TTL_SEC,
          }
        : {
            path: "/",
            httpOnly: true,
            secure: isProduction(),
            sameSite: "lax" as const,
            maxAge: VIEW_ASSET_TTL_SEC,
          },
    );
  } catch {
    // RSC may disallow Set-Cookie; client sync covers this session.
  }
}
export async function trySetViewSessionCookie(
  token: string,
  linkId: string,
  maxAgeSec: number = VIEW_SESSION_TTL_SEC,
): Promise<void> {
  try {
    const cookieStore = await cookies();
    const partitioned = await partitionedFromRequest();
    cookieStore.set(
      viewSessionCookieName(linkId),
      token,
      partitioned
        ? {
            path: "/api/view",
            httpOnly: true,
            secure: true,
            sameSite: "none" as const,
            partitioned: true,
            maxAge: maxAgeSec,
          }
        : {
            path: "/api/view",
            httpOnly: true,
            secure: isProduction(),
            sameSite: "lax" as const,
            maxAge: maxAgeSec,
          },
    );
  } catch {
    // RSC may disallow Set-Cookie.
  }
}
export function scheduleNewViewEffects(params: {
  headersList?: Headers | undefined;
  link: SsrLinkRow;
  viewId: string;
  documentId: string;
  isDownloadOnly: boolean;
  versionNumber: number;
  viewer: {
    id: string | null;
    email: string | null;
    name: string | null;
  };
}): void {
  const {
    headersList,
    link,
    viewId,
    documentId,
    isDownloadOnly,
    versionNumber,
    viewer,
  } = params;
  const organizationId = defined(link.organizationId);
  const shouldNotify = resolveNotifyEnabled({
    linkEnableNotification: link.enableNotification,
  });
  const notifyLinkName = link.name || "Untitled Link";
  const notifyDedupeKey = shouldNotify
    ? `ssr-view-notify:${docViewMessageKey({
        linkId: link.id,
        viewerId: viewer.id,
        viewerEmail: viewer.email,
        viewerName: viewer.name,
      })}`
    : null;
  after(async () => {
    let emailClaimed = !redis || !notifyDedupeKey;
    let weClaimed = false;
    if (notifyDedupeKey && redis) {
      try {
        emailClaimed = Boolean(
          await redis.set(notifyDedupeKey, "1", { nx: true, ex: 86400 }),
        );
        weClaimed = emailClaimed;
      } catch {
        emailClaimed = true;
      }
    }
    const canSendEmail = shouldNotify && emailClaimed && !isDownloadOnly;
    const canNotifyInApp = shouldNotify;
    const viewedAt = new Date();
    let emailDelivered = false;
    if (canSendEmail) {
      try {
        // emit() never throws: false means all attempts failed, so the
        // dedupe claim must be released below or the email is lost for 24h.
        emailDelivered = await emit("view:ssr:email", () =>
          sendDocViewedEmail({
            linkId: link.id,
            organizationId,
            documentName: null,
            linkName: notifyLinkName,
            viewerId: viewer.id,
            viewerEmail: viewer.email,
            viewerName: viewer.name,
            viewedAt,
          }),
        );
      } catch {
        // Released below so a retry can re-send.
      }
      if (!emailDelivered && weClaimed && notifyDedupeKey && redis) {
        await redis.del(notifyDedupeKey).catch(() => undefined);
      }
    }
    await Promise.allSettled([
      recordAuditLog({
        organizationId,
        dataroomId: link.dataRoomId ?? "",
        linkId: link.id,
        groupId: link.groupId ?? undefined,
        action: "DATAROOM_DOCUMENT_VIEWED",
        actor: {
          id: viewer.id || "anonymous",
          name: viewer.name?.trim() || viewer.email?.trim() || "Anonymous",
          email: viewer.email ?? undefined,
          type: "VIEWER",
        },
        targets: [{ type: "document", id: documentId }],
        metadata: { viewId, versionNumber, ssr: true },
      }),
      emitLinkView({
        tx: db,
        eventIdSeed: `link-viewed:${viewId}`,
        ...linkViewEventArgs(organizationId, link, { viewer }),
      }),
      canNotifyInApp
        ? emit("view:ssr", () =>
            notifyDocumentViewed({
              linkId: link.id,
              organizationId,
              linkName: notifyLinkName,
              viewerEmail: viewer.email,
              viewerName: viewer.name,
              viewerId: viewer.id,
              documentId,
              isDownloadOnly,
              viewedAt,
            }),
          )
        : Promise.resolve(),
      markViewed({
        linkId: link.id,
        viewerEmail: viewer.email,
        viewedAt: new Date(),
      }),
      isDownloadOnly
        ? recordViewMetadata({
            viewId,
            linkId: link.id,
            documentId,
            viewerId: viewer.id,
            dataroomId: link.dataRoomId ?? null,
            versionNumber,
            headersList,
          })
        : Promise.resolve(),
    ]).then((results) => {
      for (const result of results) {
        if (result.status === "rejected") {
          console.error("View side effect failed:", result.reason);
        }
      }
    });
  });
}
