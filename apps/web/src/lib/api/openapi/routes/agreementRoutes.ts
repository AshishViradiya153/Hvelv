import "server-only";

import {
  agreementAcceptancesQuerySchema,
  agreementAcceptancesResponseSchema,
  agreementOptionsQuerySchema,
  agreementOptionsResponseSchema,
  agreementsListResponseSchema,
  agreementsQuerySchema,
  pathId,
  type RouteEntry,
} from "../schemas";

export const agreementRoutes: RouteEntry[] = [
  {
    method: "get",
    path: "/agreements",
    operationId: "listAgreements",
    description: "Agreement documents in the organization.",
    bearer: true,
    query: agreementsQuerySchema,
    responses: {
      "200": {
        description: "Agreements",
        schema: agreementsListResponseSchema,
      },
    },
  },
  {
    method: "get",
    path: "/agreements/options",
    operationId: "listAgreementOptions",
    description: "Lightweight agreement picker options.",
    bearer: true,
    query: agreementOptionsQuerySchema,
    responses: {
      "200": {
        description: "Agreement options",
        schema: agreementOptionsResponseSchema,
      },
    },
  },
  {
    method: "get",
    path: "/agreements/{id}/acceptances",
    operationId: "listAgreementAcceptances",
    description:
      "Viewer acceptances for an agreement document. Excluded-room acceptances are hidden; link-scoped keys → 404. Offset by default; a signed cursor (`cursor`/`starting_after`) switches to forward-only keyset mode.",
    bearer: true,
    params: pathId,
    query: agreementAcceptancesQuerySchema,
    responses: {
      "200": {
        description: "Acceptances",
        schema: agreementAcceptancesResponseSchema,
      },
      "404": { description: "Not found" },
    },
  },
];
