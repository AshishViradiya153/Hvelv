import { withGateway } from "@/features/auth/server";
import {
  getDocumentV1,
  trashDocumentV1,
  updateDocumentV1,
} from "@/features/documents/server";

export const GET = withGateway(getDocumentV1, {
  endpoint: "GET /v1/documents/:id",
  bucket: "documents",
});

export const PATCH = withGateway(updateDocumentV1, {
  endpoint: "PATCH /v1/documents/:id",
  bucket: "documents",
});

export const DELETE = withGateway(trashDocumentV1, {
  endpoint: "DELETE /v1/documents/:id",
  bucket: "documents",
});
