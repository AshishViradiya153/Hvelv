import { withGateway } from "@/features/auth/server";
import { listDownloadsV1 } from "@/lib/api/handlers/downloads/v1Handlers";

export const GET = withGateway(listDownloadsV1, {
  endpoint: "GET /v1/downloads",
  bucket: "downloads",
  personalExempt: true,
});
