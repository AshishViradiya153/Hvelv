import { withGateway } from "@/features/auth/server";
import { deleteNotificationsV1 } from "@/lib/api/handlers/notifications/handlers";

export const POST = withGateway(deleteNotificationsV1, {
  endpoint: "POST /v1/notifications/delete",
  bucket: "notifications",
});
