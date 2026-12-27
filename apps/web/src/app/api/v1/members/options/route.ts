import { withGateway } from "@/features/auth/server";
import { listMemberOptionsV1 } from "@/lib/api/handlers/members/handlers";

export const GET = withGateway(listMemberOptionsV1, {
  endpoint: "GET /v1/members/options",
  bucket: "members",
});
