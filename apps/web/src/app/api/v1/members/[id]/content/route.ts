import { withGateway } from "@/features/auth/server";
import {
  getMemberOwnedContentV1,
  transferMemberContentV1,
} from "@/lib/api/handlers/members/[memberId]/content/handlers";

export const GET = withGateway(getMemberOwnedContentV1, {
  endpoint: "GET /v1/members/:id/content",
  bucket: "members",
});

export const POST = withGateway(transferMemberContentV1, {
  endpoint: "POST /v1/members/:id/content",
  bucket: "members",
  requireIdempotencyKey: true,
});
