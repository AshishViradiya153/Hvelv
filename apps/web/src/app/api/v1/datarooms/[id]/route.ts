import { withGateway } from "@/features/auth/server";
import {
  archiveDataroomV1,
  getDataroomV1,
  updateDataroomV1,
} from "@/features/datarooms/server";

export const GET = withGateway(getDataroomV1, {
  endpoint: "GET /v1/datarooms/:id",
  bucket: "datarooms",
});

export const PATCH = withGateway(updateDataroomV1, {
  endpoint: "PATCH /v1/datarooms/:id",
  bucket: "datarooms",
});

export const DELETE = withGateway(archiveDataroomV1, {
  endpoint: "DELETE /v1/datarooms/:id",
  bucket: "datarooms",
});
