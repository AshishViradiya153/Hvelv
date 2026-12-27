import { withGateway } from "@/features/auth/server";
import { listDataroomAuditActorsV1 } from "@/lib/api/handlers/datarooms/[id]/audit-logs/handlers";

export const GET = withGateway(listDataroomAuditActorsV1, {
  endpoint: "GET /v1/datarooms/:id/audit-logs/actors",
  bucket: "analytics",
});
