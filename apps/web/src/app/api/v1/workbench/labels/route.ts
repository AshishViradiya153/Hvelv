import { withGateway } from "@/features/auth/server";
import { getWorkbenchTabLabelsV1 } from "@/lib/api/handlers/workbench/labels/handlers";

export const GET = withGateway(getWorkbenchTabLabelsV1, {
  endpoint: "GET /v1/workbench/labels",
  bucket: "content",
});
