import { withGateway } from "@/features/auth/server";
import {
  getDomainVerificationStatusV1,
  verifyDomainV1,
} from "@/features/organization/server";

export const GET = withGateway(getDomainVerificationStatusV1, {
  endpoint: "GET /v1/domains/:domain/verify",
  bucket: "domains",
});
export const POST = withGateway(verifyDomainV1, {
  endpoint: "POST /v1/domains/:domain/verify",
  bucket: "domains",
  requireIdempotencyKey: true,
});
