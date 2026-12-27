import { withGateway } from "@/features/auth/server";
import {
  deleteViewerV1,
  getViewerV1,
  updateViewerV1,
} from "@/features/content/server";

export const GET = withGateway(getViewerV1, {
  endpoint: "GET /v1/viewers/:id",
  bucket: "viewers",
});

export const PATCH = withGateway(updateViewerV1, {
  endpoint: "PATCH /v1/viewers/:id",
  bucket: "viewers",
});

export const DELETE = withGateway(deleteViewerV1, {
  endpoint: "DELETE /v1/viewers/:id",
  bucket: "viewers",
});
