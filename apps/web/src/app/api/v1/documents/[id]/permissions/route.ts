import { withGateway } from "@/features/auth/server";
import { getPermsV1 } from "@/lib/api/handlers/documents/[documentId]/permissions/handlers";

export const GET = withGateway(getPermsV1, {
  endpoint: "GET /v1/documents/:id/permissions",
  bucket: "documents",
});
