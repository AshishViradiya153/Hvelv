import { withGateway } from "@/features/auth/server";
import { getBrandKitV1 } from "@/lib/api/handlers/brand-kits/[brandKitId]/handlers";

export const GET = withGateway(getBrandKitV1, {
  endpoint: "GET /v1/brand-kits/:id",
  bucket: "brand-kits",
});
