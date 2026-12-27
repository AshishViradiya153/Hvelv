import { withGateway } from "@/features/auth/server";
import {
  deleteDomainV1,
  getDomainV1,
  updateDomainV1,
} from "@/features/organization/server";

export const GET = withGateway(getDomainV1, {
  endpoint: "GET /v1/domains/:domain",
  bucket: "domains",
});
export const PATCH = withGateway(updateDomainV1, {
  endpoint: "PATCH /v1/domains/:domain",
  bucket: "domains",
});
export const DELETE = withGateway(deleteDomainV1, {
  endpoint: "DELETE /v1/domains/:domain",
  bucket: "domains",
});
