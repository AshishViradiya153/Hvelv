import { withGateway } from "@/features/auth/server";
import {
  deleteTagV1,
  getTagV1,
  updateTagV1,
} from "@/lib/api/handlers/tags/[tagId]/handlers";

export const GET = withGateway(getTagV1, {
  endpoint: "GET /v1/tags/:id",
  bucket: "tags",
});

export const PATCH = withGateway(updateTagV1, {
  endpoint: "PATCH /v1/tags/:id",
  bucket: "tags",
});

export const DELETE = withGateway(deleteTagV1, {
  endpoint: "DELETE /v1/tags/:id",
  bucket: "tags",
});
