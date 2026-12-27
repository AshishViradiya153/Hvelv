import { NextRequest } from "next/server";

/** v1 routes carry invitationId in the path; clone the session request with it merged into the body. */
export async function withPathInvitationId(
  request: NextRequest,
  invitationId: string,
): Promise<NextRequest> {
  const body = (await request
    .clone()
    .json()
    .catch(() => ({}))) as Record<string, unknown>;
  return new NextRequest(request.url, {
    method: request.method,
    headers: request.headers,
    body: JSON.stringify({ ...body, invitationId }),
  });
}
