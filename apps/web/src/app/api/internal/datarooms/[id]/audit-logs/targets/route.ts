import { withGateway } from "@/features/auth/server";
import { listDataroomAuditTargetsV1 } from "@/lib/api/handlers/datarooms/[id]/audit-logs/handlers";

export const GET = withGateway(listDataroomAuditTargetsV1, {
  endpoint: "GET /v1/datarooms/:id/audit-logs/targets",
  bucket: "analytics",
});
