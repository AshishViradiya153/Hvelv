import { withGateway } from "@/features/auth/server";
import { listContentV1 } from "@/lib/api/handlers/content/handlers";

export const GET = withGateway(listContentV1, {
  endpoint: "GET /v1/content",
  bucket: "content",
});
