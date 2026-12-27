import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import type { ApiActor } from "@/features/auth/server/api-key/actor";
import * as webhookService from "@/features/organization/server/webhooks/webhooks.service";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { readJsonBody } from "@/lib/api/utils";

export async function listDeadLettersHandler(
  request: NextRequest,
  actor: ApiActor,
) {
  const parsed = z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .safeParse(request.nextUrl.searchParams.get("limit") ?? "50");
  if (!parsed.success) {
    throw new ApiError({ code: "bad_request", message: "Invalid limit" });
  }
  const rows = await webhookService.listDeadLetters(actor, parsed.data);
  return NextResponse.json({
    data: rows.map((r) => ({
      outboxId: r.outboxId,
      eventName: r.eventName,
      attempts: r.attempts,
      createdAt: r.createdAt.toISOString(),
    })),
  });
}

export async function requeueDeadLetterHandler(
  _request: NextRequest,
  actor: ApiActor,
  params: RouteParams,
) {
  const outboxId = routeParam(params, "outboxId");
  const result = await webhookService.requeueDeadLetter(actor, outboxId);
  return NextResponse.json({ data: result });
}

const replaySchema = z
  .object({
    from: z.iso.datetime(),
    to: z.iso.datetime(),
    types: z.array(z.string().min(1).max(200)).max(100).optional(),
  })
  .strict();

export async function replayWebhookHandler(
  request: NextRequest,
  actor: ApiActor,
  params: RouteParams,
) {
  const webhookId = routeParam(params, "webhookId");
  const body = replaySchema.parse(await readJsonBody(request));
  const from = new Date(body.from);
  const to = new Date(body.to);
  if (from > to) {
    throw new ApiError({
      code: "bad_request",
      message: "`from` must be before `to`",
    });
  }
  const result = await webhookService.replayFailedDeliveries(actor, webhookId, {
    from,
    to,
    types: body.types,
  });
  return NextResponse.json({ data: result });
}
