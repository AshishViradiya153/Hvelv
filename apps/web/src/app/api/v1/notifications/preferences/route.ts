import { withGateway } from "@/features/auth/server";
import {
  preferencesHandlerV1,
  updatePreferenceV1,
} from "@/lib/api/handlers/notifications/handlers";

export const GET = withGateway(preferencesHandlerV1, {
  endpoint: "GET /v1/notifications/preferences",
  bucket: "notifications",
});

export const PATCH = withGateway(updatePreferenceV1, {
  endpoint: "PATCH /v1/notifications/preferences",
  bucket: "notifications",
});
