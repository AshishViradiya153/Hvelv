import { withGateway } from "@/features/auth/server";
import { getDocumentAcceptancesV1 } from "@/lib/api/handlers/documents/[documentId]/acceptances/handlers";

export const GET = withGateway(getDocumentAcceptancesV1, {
  endpoint: "GET /v1/documents/:id/acceptances",
  bucket: "documents",
});
