import { listDocumentVisitsV1 } from "@/features/analytics/server";
import { withGateway } from "@/features/auth/server";

export const GET = withGateway(listDocumentVisitsV1, {
  endpoint: "GET /v1/documents/:id/visits",
  bucket: "analytics",
});
