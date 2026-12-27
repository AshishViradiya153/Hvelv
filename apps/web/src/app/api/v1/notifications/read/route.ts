import { withGateway } from "@/features/auth/server";
import { markReadV1 } from "@/lib/api/handlers/notifications/handlers";

export const POST = withGateway(markReadV1, {
  endpoint: "POST /v1/notifications/read",
  bucket: "notifications",
});
