import { withGateway } from "@/features/auth/server";
import { unreadNotificationsV1 } from "@/lib/api/handlers/notifications/handlers";

export const GET = withGateway(unreadNotificationsV1, {
  endpoint: "GET /v1/notifications/unread-count",
  bucket: "notifications",
});
