import { withGateway } from "@/features/auth/server";
import { listBrandKitsV1 } from "@/lib/api/handlers/brand-kits/handlers";

export const GET = withGateway(listBrandKitsV1, {
  endpoint: "GET /v1/brand-kits",
  bucket: "brand-kits",
});
