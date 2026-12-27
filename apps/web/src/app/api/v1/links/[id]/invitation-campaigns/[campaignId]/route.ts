import { withGateway } from "@/features/auth/server";
import { getCampaignV1 } from "@/lib/api/handlers/links/[linkId]/invitation-campaigns/[campaignId]/handlers";

export const GET = withGateway(getCampaignV1, {
  endpoint: "GET /v1/links/:id/invitation-campaigns/:campaignId",
  bucket: "links",
});
