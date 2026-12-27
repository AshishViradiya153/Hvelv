import { listRoomAuditLogsV1 } from "@/features/analytics/server";
import { withGateway } from "@/features/auth/server";

export const GET = withGateway(listRoomAuditLogsV1, {
  endpoint: "GET /v1/datarooms/:id/audit-logs",
  bucket: "analytics",
});
