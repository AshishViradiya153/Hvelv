import { withGateway } from "@/features/auth/server";
import { listAgreementOptionsV1 } from "@/lib/api/handlers/agreements/handlers";

export const GET = withGateway(listAgreementOptionsV1, {
  endpoint: "GET /v1/agreements/options",
  bucket: "agreements",
});
