import { withGateway } from "@/features/auth/server";
import { getAgreementAcceptancesV1 } from "@/lib/api/handlers/agreements/acceptances";

export const GET = withGateway(getAgreementAcceptancesV1, {
  endpoint: "GET /v1/agreements/:id/acceptances",
  bucket: "agreements",
});
