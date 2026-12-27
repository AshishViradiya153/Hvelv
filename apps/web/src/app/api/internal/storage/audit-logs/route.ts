import { withGateway } from "@/features/auth/server";
import { listStorageLogsV1 } from "@/lib/api/handlers/storage/audit-logs/handlers";

export const GET = withGateway(listStorageLogsV1, {
  endpoint: "GET /v1/storage/audit-logs",
  bucket: "analytics",
});
