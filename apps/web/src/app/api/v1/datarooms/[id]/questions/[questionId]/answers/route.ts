import { withGateway } from "@/features/auth/server";
import { getAnswersV1 } from "@/lib/api/handlers/datarooms/[id]/questions/[questionId]/answers/handlers";

export const GET = withGateway(getAnswersV1, {
  endpoint: "GET /v1/datarooms/:id/questions/:questionId/answers",
  bucket: "datarooms",
});
