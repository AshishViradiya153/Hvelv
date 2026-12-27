import { withGateway } from "@/features/auth/server";
import { downloadExportV1 } from "@/lib/api/handlers/exports/download";

export const GET = withGateway(downloadExportV1, {
  endpoint: "GET /v1/exports/:id/download",
  bucket: "exports",
});
