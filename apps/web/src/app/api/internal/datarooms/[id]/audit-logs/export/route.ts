import { withGateway } from "@/features/auth/server";
import { getAuditLogsExportV1 } from "@/lib/api/handlers/datarooms/[id]/audit-logs/export/handlers";

export const maxDuration = 300;

export const GET = withGateway(getAuditLogsExportV1, {
  endpoint: "GET /v1/datarooms/:id/audit-logs/export",
  bucket: "exports",
});
