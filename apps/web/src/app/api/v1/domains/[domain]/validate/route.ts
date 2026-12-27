import { withGateway } from "@/features/auth/server";
import { validateDomainV1 } from "@/features/organization/server";

export const GET = withGateway(validateDomainV1, {
  endpoint: "GET /v1/domains/:domain/validate",
  bucket: "domains",
});
