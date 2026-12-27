import { withGateway } from "@/features/auth/server";
import { checkSlugV1 } from "@/lib/api/handlers/links/check-slug/handlers";

export const GET = withGateway(checkSlugV1, {
  endpoint: "GET /v1/links/check-slug",
  bucket: "links",
});
