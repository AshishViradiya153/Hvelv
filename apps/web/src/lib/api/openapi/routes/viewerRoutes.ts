import {
  contactDetailSchema,
  contactPathSchema,
  createViewerBodySchema,
  updateViewerBodySchema,
  viewerDetailSchema,
  viewerInvitationsPayloadSchema,
  viewerMutationSchema,
  viewerSchema,
  viewersListQuerySchema,
  viewerVisitsPayloadSchema,
  viewerVisitsQuerySchema,
} from "@hvelv/shared/api/schemas/viewers";

import "server-only";

import { cursorPageSchema } from "@/lib/api/cursorPage";

import { dataEnvelope, pathId, type RouteEntry } from "../schemas";

export const viewerRoutes: RouteEntry[] = [
  {
    method: "get",
    path: "/viewers",
    operationId: "listViewers",
    description:
      "Newest first; page with `limit` + `cursor`. Dataroom-scoped keys must pass `?dataroomId=`; link-scoped keys cannot list.",
    bearer: true,
    query: viewersListQuerySchema,
    responses: {
      "200": {
        description: "Viewers",
        schema: cursorPageSchema(viewerSchema),
      },
    },
  },
  {
    method: "patch",
    path: "/viewers/{id}",
    operationId: "updateViewer",
    description:
      "Update a viewer's name or archive flag. Narrowed (link/room) keys → 404.",
    bearer: true,
    params: pathId,
    body: updateViewerBodySchema,
    responses: {
      "200": {
        description: "Viewer",
        schema: dataEnvelope(viewerMutationSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "delete",
    path: "/viewers/{id}",
    operationId: "deleteViewer",
    description:
      "Archive a viewer. Narrowed (link/room) keys → 404. Returns 204. Invitations happen via POST /links/{id}/invitations.",
    bearer: true,
    params: pathId,
    responses: {
      "204": { description: "Archived" },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/viewers/{id}",
    operationId: "getViewer",
    description: "Single viewer. Out-of-scope → 404.",
    bearer: true,
    params: pathId,
    responses: {
      "200": {
        description: "Viewer",
        schema: dataEnvelope(viewerDetailSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "post",
    path: "/viewers",
    operationId: "createViewer",
    description:
      "Create a contact (or return the existing one for the email). Requires `Idempotency-Key`.",
    bearer: true,
    requireIdempotencyKey: true,
    body: createViewerBodySchema,
    responses: {
      "201": {
        description: "Created viewer",
        schema: dataEnvelope(viewerDetailSchema),
      },
    },
  },
  {
    method: "get",
    path: "/viewers/{id}/visits",
    operationId: "listViewerVisits",
    description:
      "Visit history for a contact. Offset by default; `cursor` (from `nextCursor`) pages the default order by keyset. Narrowed keys → 404.",
    bearer: true,
    params: pathId,
    query: viewerVisitsQuerySchema,
    responses: {
      "200": {
        description: "Viewer visits",
        schema: dataEnvelope(viewerVisitsPayloadSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/viewers/{id}/invitations",
    operationId: "listViewerInvitations",
    description: "Invitations sent to a contact.",
    bearer: true,
    params: pathId,
    responses: {
      "200": {
        description: "Viewer invitations",
        schema: dataEnvelope(viewerInvitationsPayloadSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/contacts/{viewerId}",
    operationId: "listContactVisits",
    description:
      "Visits history for one contact. Offset by default; `cursor` (from `nextCursor`) pages the default order by keyset.",
    bearer: true,
    params: contactPathSchema,
    query: viewerVisitsQuerySchema,
    responses: {
      "200": {
        description: "Contact visits",
        schema: dataEnvelope(viewerVisitsPayloadSchema),
      },
      "404": { description: "Not found" },
    },
  },
  {
    method: "get",
    path: "/contacts/{viewerId}/viewer",
    operationId: "getContact",
    description: "Contact record (ETag / 304).",
    bearer: true,
    conditional: true,
    params: contactPathSchema,
    responses: {
      "200": {
        description: "Contact",
        schema: dataEnvelope(contactDetailSchema),
      },
      "304": { description: "Not modified" },
      "404": { description: "Not found" },
    },
  },
];
