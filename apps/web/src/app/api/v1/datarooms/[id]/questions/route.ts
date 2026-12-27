import { withGateway } from "@/features/auth/server";
import { getQuestionsV1 } from "@/lib/api/handlers/datarooms/[id]/questions/handlers";

export const GET = withGateway(getQuestionsV1, {
  endpoint: "GET /v1/datarooms/:id/questions",
  bucket: "datarooms",
});
