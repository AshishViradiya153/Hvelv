import { withGateway } from "@/features/auth/server";
import { markUnreadV1 } from "@/lib/api/handlers/notifications/handlers";

export const POST = withGateway(markUnreadV1, {
  endpoint: "POST /v1/notifications/unread",
  bucket: "notifications",
});
