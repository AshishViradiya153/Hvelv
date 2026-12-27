import "server-only";

import {
  brandKitDetailSchema,
  brandKitsListResponseSchema,
  dataEnvelope,
  pathId,
  type RouteEntry,
} from "../schemas";

export const brandKitRoutes: RouteEntry[] = [
  {
    method: "get",
    path: "/brand-kits",
    operationId: "listBrandKits",
    description: "Brand kits.",
    bearer: true,
    responses: {
      "200": {
        description: "Brand kits",
        schema: brandKitsListResponseSchema,
      },
    },
  },
  {
    method: "get",
    path: "/brand-kits/{id}",
    operationId: "getBrandKit",
    description: "Brand kit details.",
    bearer: true,
    params: pathId,
    responses: {
      "200": {
        description: "Brand kit",
        schema: dataEnvelope(brandKitDetailSchema),
      },
      "404": { description: "Not found" },
    },
  },
];
