import { withGateway } from "@/features/auth/server";
import { getInviteSettingsV1 } from "@/lib/api/handlers/link-invitation-settings/handlers";

export const GET = withGateway(getInviteSettingsV1, {
  endpoint: "GET /v1/link-invitation-settings",
  bucket: "links",
});
