import { withGateway } from "@/features/auth/server";
import {
  createLinkPresetV1,
  listLinkPresetsV1,
} from "@/lib/api/handlers/link-presets/handlers";

export const GET = withGateway(listLinkPresetsV1, {
  endpoint: "GET /v1/link-presets",
  bucket: "link-presets",
});

export const POST = withGateway(createLinkPresetV1, {
  endpoint: "POST /v1/link-presets",
  bucket: "link-presets",
  requireIdempotencyKey: true,
});
