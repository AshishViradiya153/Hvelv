import { withGateway } from "@/features/auth/server";
import { listNotificationsV1 } from "@/lib/api/handlers/notifications/handlers";

export const GET = withGateway(listNotificationsV1, {
  endpoint: "GET /v1/notifications",
  bucket: "notifications",
});
