import { withGateway } from "@/features/auth/server";
import {
  resolveDomainConnectStateV1,
  startDomainConnectV1,
} from "@/features/organization/server";

export const POST = withGateway(startDomainConnectV1, {
  endpoint: "POST /v1/domains/domain-connect",
  bucket: "domains",
  requireIdempotencyKey: true,
});
export const GET = withGateway(resolveDomainConnectStateV1, {
  endpoint: "GET /v1/domains/domain-connect",
  bucket: "domains",
});
