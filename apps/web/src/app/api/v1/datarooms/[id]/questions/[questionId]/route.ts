import { withGateway } from "@/features/auth/server";
import { getQuestionV1 } from "@/lib/api/handlers/datarooms/[id]/questions/[questionId]/handlers";

export const GET = withGateway(getQuestionV1, {
  endpoint: "GET /v1/datarooms/:id/questions/:questionId",
  bucket: "datarooms",
});
