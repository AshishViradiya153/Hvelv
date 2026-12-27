import { withGateway } from "@/features/auth/server";
import { markSeenV1 } from "@/lib/api/handlers/notifications/handlers";

export const POST = withGateway(markSeenV1, {
  endpoint: "POST /v1/notifications/seen",
  bucket: "notifications",
});
