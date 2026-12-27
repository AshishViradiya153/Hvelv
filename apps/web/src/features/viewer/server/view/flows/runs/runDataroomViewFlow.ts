import { defined } from "@/lib/defined";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  fetchDataroomPreview,
  type DataroomPreview,
} from "@/features/datarooms/server";
import type { AgreementAcceptanceMetadata } from "@/features/viewer/server/utils/tokens/agreementAcceptance";
import { resolveViewViewer } from "@/features/viewer/server/view/analytics/viewViewer";
import { authorizeDataroomGroup } from "@/features/viewer/server/view/auth/gate/authorizeDataroomGroup";
import { scheduleDataroomViewEffects } from "@/features/viewer/server/view/flows/effects/scheduleDataroomViewEffects";
import { createDataroomView } from "@/features/viewer/server/view/flows/runs/createDataroomView";
import { finalizeRoomView } from "@/features/viewer/server/view/flows/runs/finalizeRoomView";
import type { DataroomViewLink } from "@/features/viewer/server/view/links/loads/loadDataroomViewLink";

type AuthSession = Parameters<typeof resolveViewViewer>[0]["session"];
type ExistingSession = {
  sessionId: string;
  viewId?: string | null | undefined;
  viewerId?: string | null | undefined;
  email?: string | null | undefined;
  expiresAt: string | Date;
} | null;
export async function runDataroomViewFlow(opts: {
  request: NextRequest;
  link: DataroomViewLink;
  linkId: string;
  dataRoomId: string;
  email: string | undefined;
  name: string | undefined;
  isEmailVerified: boolean;
  isPreview: boolean;
  isTeamMember: boolean;
  previewUserId: string | null;
  plainAuthToken: string | null;
  shouldBindSessionEmail: boolean;
  existingSession: ExistingSession;
  authSession: AuthSession;
  agreementAcceptance: AgreementAcceptanceMetadata | null;
  ipAddressValue: string;
}): Promise<NextResponse> {
  const {
    request,
    link,
    linkId,
    dataRoomId,
    name,
    isPreview,
    isTeamMember,
    previewUserId,
    plainAuthToken,
    shouldBindSessionEmail,
    existingSession,
    authSession,
    agreementAcceptance,
    ipAddressValue,
  } = opts;
  let email = opts.email;
  let isEmailVerified = opts.isEmailVerified;
  let viewer: {
    id: string;
    email: string;
    verified: boolean;
  } | null = null;
  let effectiveEmail: string | null = null;
  let viewerIsInternal = false;
  const emailForViewer = shouldBindSessionEmail
    ? email?.trim() || existingSession?.email?.trim() || ""
    : email?.trim() || "";
  if (!email?.trim() && emailForViewer && shouldBindSessionEmail) {
    email = emailForViewer;
  }
  if (emailForViewer && !isPreview) {
    const result = await resolveViewViewer({
      organizationId: defined(link.organizationId),
      email: emailForViewer,
      verified: isEmailVerified,
      session: authSession,
      sessionViewerId: existingSession?.viewerId,
    });
    viewer = result.viewer;
    effectiveEmail = result.email;
    viewerIsInternal = result.isInternal;
    isEmailVerified = result.verified;
  }
  const groupAuth = await authorizeDataroomGroup({
    audienceType: link.audienceType,
    groupId: link.groupId,
    viewer,
    isPreview,
    effectiveEmail,
    organizationId: link.organizationId,
  });
  if (!groupAuth.ok) return groupAuth.response;
  const group = groupAuth.group;
  const effectiveGroupIdForPreview =
    link.audienceType === "GROUP" ? link.groupId || undefined : undefined;
  const previewTask: Promise<DataroomPreview | null> = fetchDataroomPreview({
    dataroomId: dataRoomId,
    organizationId: defined(link.organizationId),
    groupId: effectiveGroupIdForPreview,
    linkId: link.id,
    audienceType: link.audienceType,
    isPreview,
  }).catch((error: unknown) => {
    console.error("Failed to fetch dataroom preview:", error);
    return null;
  });
  const { dataroomView, isNewDataroomView, viewDispatch } =
    await createDataroomView({
      link,
      linkId,
      dataRoomId,
      email,
      effectiveEmail,
      name,
      isEmailVerified,
      isPreview,
      existingSessionViewId: existingSession?.viewId,
      hasExistingSession: Boolean(existingSession),
      viewer,
      agreementAcceptance,
    });
  if (dataroomView && (isNewDataroomView || dataroomView.agreementAcceptance)) {
    scheduleDataroomViewEffects({
      request,
      link,
      linkId,
      dataRoomId,
      email,
      effectiveEmail,
      name,
      isPreview,
      isNewDataroomView,
      viewer,
      viewerIsInternal,
      group,
      dataroomView,
      viewDispatch,
    });
  }
  const previewData = await previewTask;
  return finalizeRoomView({
    request,
    link,
    linkId,
    dataRoomId,
    email,
    name,
    effectiveEmail,
    isPreview,
    isTeamMember,
    previewUserId,
    plainAuthToken,
    ipAddressValue,
    existingSession,
    viewer,
    dataroomView,
    previewData,
  });
}
