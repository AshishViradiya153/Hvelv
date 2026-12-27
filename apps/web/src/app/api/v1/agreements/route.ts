import { withGateway } from "@/features/auth/server";
import { listAgreementsV1 } from "@/lib/api/handlers/agreements/handlers";

export const GET = withGateway(listAgreementsV1, {
  endpoint: "GET /v1/agreements",
  bucket: "agreements",
});
