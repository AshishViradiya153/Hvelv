import { withGateway } from "@/features/auth/server";
import { getLinkDetailV1 } from "@/lib/api/handlers/links/[linkId]/detail/handlers";

export const GET = withGateway(getLinkDetailV1, {
  endpoint: "GET /v1/links/:id/detail",
  bucket: "links",
});
