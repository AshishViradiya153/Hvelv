/* @license Enterprise */

import { getOrgInviteSettings } from "@/features/sharing/server/queries/invitations/getInviteSettings";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";

async function getInviteSettingsCore(organizationId: string) {
  return getOrgInviteSettings({ organizationId });
}

export async function getInviteSettingsV1(
  _request: NextRequest,
  context: ApiKeyContext,
) {
  assertOrgScoped(actorFromApiKey(context));
  return NextResponse.json({
    data: await getInviteSettingsCore(context.organizationId),
  });
}
