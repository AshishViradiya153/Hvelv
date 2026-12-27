import { withGateway } from "@/features/auth/server";
import { setPrimaryDomainV1 } from "@/features/organization/server";

export const POST = withGateway(setPrimaryDomainV1, {
  endpoint: "POST /v1/domains/:domain/primary",
  bucket: "domains",
  requireIdempotencyKey: true,
});
