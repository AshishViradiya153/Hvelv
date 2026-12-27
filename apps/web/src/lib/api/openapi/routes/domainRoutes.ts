import "server-only";

import { z } from "zod";

import {
  createDomainBodySchema,
  dataEnvelope,
  domainPath,
  domainSchema,
  domainsPageSchema,
  domainValidateSchema,
  domainVerificationSchema,
  updateDomainBodySchema,
  type RouteEntry,
} from "../schemas";

export const domainRoutes: RouteEntry[] = [
  {
    method: "get",
    path: "/domains",
    operationId: "listDomains",
    description:
      "Custom domains with link counts. Cursor pagination (`limit` + `cursor`, `order=asc|desc` on createdAt).",
    bearer: true,
    query: z.object({
      search: z.string().optional(),
      verified: z.string().optional(),
      archived: z.string().optional(),
      order: z.string().optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
      cursor: z.string().optional(),
    }),
    responses: {
      "200": { description: "Domains", schema: domainsPageSchema },
    },
  },
  {
    method: "post",
    path: "/domains",
    operationId: "createDomain",
    description: "Add a custom domain. Requires `Idempotency-Key`.",
    bearer: true,
    body: createDomainBodySchema,
    requireIdempotencyKey: true,
    responses: {
      "201": {
        description: "Created domain",
        schema: dataEnvelope(domainSchema),
      },
      "409": { description: "Domain already in use" },
      "422": { description: "Domain conflict or invalid" },
    },
  },
  {
    method: "get",
    path: "/domains/{domain}",
    operationId: "getDomain",
    description: "Domain details by slug.",
    bearer: true,
    params: domainPath,
    responses: {
      "200": {
        description: "Domain",
        schema: dataEnvelope(domainSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "patch",
    path: "/domains/{domain}",
    operationId: "updateDomain",
    description:
      "Rename a domain or change its expired/not-found URLs, primary or archived flags.",
    bearer: true,
    params: domainPath,
    body: updateDomainBodySchema,
    responses: {
      "200": {
        description: "Domain",
        schema: dataEnvelope(domainSchema),
      },
      "404": { description: "Not found" },
      "409": { description: "Domain already in use" },
    },
  },
  {
    method: "delete",
    path: "/domains/{domain}",
    operationId: "deleteDomain",
    description:
      "Remove a custom domain. The domain is archived immediately and every link belonging to it is permanently deleted in the background (including stored watermark images); this action cannot be undone. Repeating DELETE on an already archived domain is idempotent and resumes an interrupted purge. Returns the domain slug.",
    bearer: true,
    params: domainPath,
    responses: {
      "200": {
        description: "Archived domain slug",
        schema: dataEnvelope(z.object({ slug: z.string() })),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/domains/{domain}/validate",
    operationId: "validateDomain",
    description:
      "Availability check: `available`, `invalid`, `conflict`, or `has site`.",
    bearer: true,
    params: domainPath,
    responses: {
      "200": {
        description: "Availability",
        schema: dataEnvelope(domainValidateSchema),
      },
    },
  },
  {
    method: "get",
    path: "/domains/{domain}/verify",
    operationId: "getDomainVerification",
    description:
      "Read-only DNS verification status. Safe to poll; never mutates.",
    bearer: true,
    params: domainPath,
    responses: {
      "200": {
        description: "Verification status",
        schema: dataEnvelope(domainVerificationSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "post",
    path: "/domains/{domain}/verify",
    operationId: "verifyDomain",
    description:
      "Run verification now and return the fresh status. Requires `Idempotency-Key`.",
    bearer: true,
    params: domainPath,
    requireIdempotencyKey: true,
    responses: {
      "200": {
        description: "Verification status",
        schema: dataEnvelope(domainVerificationSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "post",
    path: "/domains/{domain}/primary",
    operationId: "setPrimaryDomain",
    description:
      "Make this the primary domain (must be verified). Requires `Idempotency-Key`.",
    bearer: true,
    params: domainPath,
    requireIdempotencyKey: true,
    responses: {
      "200": {
        description: "Domain",
        schema: dataEnvelope(domainSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "post",
    path: "/domains/domain-connect",
    operationId: "startDomainConnect",
    description:
      "Start Vercel Domain Connect: returns a signed `applyUrl` to hand to the DNS provider. Requires `Idempotency-Key`.",
    bearer: true,
    body: createDomainBodySchema,
    requireIdempotencyKey: true,
    responses: {
      "201": {
        description: "Apply URL",
        schema: dataEnvelope(z.object({ applyUrl: z.string() })),
      },
    },
  },
  {
    method: "get",
    path: "/domains/domain-connect",
    operationId: "resolveDomainConnect",
    description:
      "Resolve a Domain Connect callback `state` to the connected domain slug. Single-use.",
    bearer: true,
    query: z.object({ state: z.string().min(1) }),
    responses: {
      "200": {
        description: "Connected domain",
        schema: dataEnvelope(z.object({ domainSlug: z.string() })),
      },
    },
  },
];
