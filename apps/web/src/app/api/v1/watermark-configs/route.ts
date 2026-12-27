import { withGateway } from "@/features/auth/server";
import { listWatermarkConfigsV1 } from "@/lib/api/handlers/watermark-configs/handlers";

export const GET = withGateway(listWatermarkConfigsV1, {
  endpoint: "GET /v1/watermark-configs",
  bucket: "watermark-configs",
});
