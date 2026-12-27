import type { MemberRole } from "@hvelv/db";

import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import {
  getOwnedContentSummary,
  transferOwnedContent,
} from "@/lib/api/session/contentTransfer.service";
import { readJsonBody } from "@/lib/api/utils";

async function getMemberOwnedContentCore(
  organizationId: string,
  memberId: string,
) {
  const summary = await getOwnedContentSummary(organizationId, memberId);
  return {
    documents: summary.documents,
    folders: summary.folders,
    datarooms: summary.datarooms,
    dataroom_folders: summary.dataroomFolders,
    total:
      summary.documents +
      summary.folders +
      summary.datarooms +
      summary.dataroomFolders,
  };
}

export async function getMemberOwnedContentV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  assertOrgScoped(actorFromApiKey(context));
  return NextResponse.json({
    data: await getMemberOwnedContentCore(
      context.organizationId,
      routeParam(params, "id"),
    ),
  });
}

const transferSchema = z.object({ targetMemberId: z.string().min(1) });

async function transferMemberContentCore(args: {
  organizationId: string;
  userId: string;
  role: MemberRole;
  memberId: string;
  request: NextRequest;
}) {
  const body = await readJsonBody(args.request);
  const { targetMemberId } = transferSchema.parse(body);

  const result = await transferOwnedContent({
    organizationId: args.organizationId,
    actorUserId: args.userId,
    role: args.role,
    memberId: args.memberId,
    targetMemberId,
  });

  return {
    transferred: {
      documents: result.transferred.documents,
      folders: result.transferred.folders,
      datarooms: result.transferred.datarooms,
      dataroom_folders: result.transferred.dataroomFolders,
    },
  };
}

export async function transferMemberContentV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return NextResponse.json({
    data: await transferMemberContentCore({
      organizationId: context.organizationId,
      userId: actor.userId,
      role: actor.role,
      memberId: routeParam(params, "id"),
      request,
    }),
  });
}
