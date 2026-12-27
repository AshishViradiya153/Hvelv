import { withGateway } from "@/features/auth/server";
import { createDomainV1, listDomainsV1 } from "@/features/organization/server";

export const GET = withGateway(listDomainsV1, {
  endpoint: "GET /v1/domains",
  bucket: "domains",
});
export const POST = withGateway(createDomainV1, {
  endpoint: "POST /v1/domains",
  bucket: "domains",
  requireIdempotencyKey: true,
});
