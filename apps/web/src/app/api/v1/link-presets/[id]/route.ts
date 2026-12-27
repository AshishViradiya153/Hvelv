import { withGateway } from "@/features/auth/server";
import {
  deleteLinkPresetV1,
  getLinkPresetV1,
  updateLinkPresetV1,
} from "@/lib/api/handlers/link-presets/[linkPresetId]/handlers";

export const GET = withGateway(getLinkPresetV1, {
  endpoint: "GET /v1/link-presets/:id",
  bucket: "link-presets",
});

export const PATCH = withGateway(updateLinkPresetV1, {
  endpoint: "PATCH /v1/link-presets/:id",
  bucket: "link-presets",
});

export const DELETE = withGateway(deleteLinkPresetV1, {
  endpoint: "DELETE /v1/link-presets/:id",
  bucket: "link-presets",
});
