import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { emailSubjectSchema } from "@hvelv/emails/lib/subject";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { toInvitation } from "@/features/sharing/server/invitations/api-v1/schema";
import { createInvitation } from "@/features/sharing/server/invitations/invitations.service";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { readJsonBody } from "@/lib/api/utils";

export const createInvitationBodySchema = z
  .object({
    emails: z
      .array(z.string().trim().check(z.email()).max(320))
      .min(1)
      .max(200)
      .describe("Recipients to invite."),
    subject: emailSubjectSchema.describe("Email subject."),
    message: z
      .string()
      .trim()
      .max(2500)
      .nullable()
      .optional()
      .describe("Optional custom message."),
    distributionMode: z
      .enum(["SINGLE_LINK", "PER_RECIPIENT_LINK"])
      .optional()
      .describe(
        "SINGLE_LINK shares one URL; PER_RECIPIENT_LINK mints per-recipient links.",
      ),
  })
  .strict();

export async function createInvitationV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const id = routeParam(params, "id");
  const body = createInvitationBodySchema.parse(await readJsonBody(request));
  const invitation = await createInvitation(actorFromApiKey(context), id, {
    emails: body.emails,
    subject: body.subject,
    message: body.message,
    distributionMode: body.distributionMode,
    sendMode: "now",
  });
  if (!invitation) {
    throw new ApiError({ code: "not_found", message: "Link not found" });
  }
  return NextResponse.json({ data: toInvitation(invitation) }, { status: 201 });
}
