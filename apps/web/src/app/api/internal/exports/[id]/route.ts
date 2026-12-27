import { withGateway } from "@/features/auth/server";
import { getExportV1 } from "@/lib/api/handlers/exports/handlers";

export const GET = withGateway(getExportV1, {
  endpoint: "GET /v1/exports/:id",
  bucket: "exports",
});
