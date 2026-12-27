/* @license Enterprise */

import { withGateway } from "@/features/auth/server";
import { listCampaignsV1 } from "@/lib/api/handlers/links/[linkId]/invitation-campaigns/handlers";

export const GET = withGateway(listCampaignsV1, {
  endpoint: "GET /v1/links/:id/invitation-campaigns",
  bucket: "links",
});
