import type { QuestionPriority, QuestionStatus } from "@hvelv/db/enums";

/** Filter/page params shared by the room-questions client hook, HTTP
 * handler, and server query (single definition, no drift). */
export type RoomQuestionFilterParams = {
  status?: QuestionStatus[] | undefined;
  priority?: QuestionPriority[] | undefined;
  assignedToId?: string[] | undefined;
  isPublished?: string[] | undefined;
  documentId?: string[] | undefined;
  folderId?: string[] | undefined;
  askedBy?: string | undefined;
  askedViewerId?: string | undefined;
  askedUserId?: string | undefined;
  page?: number | undefined;
  perPage?: number | undefined;
  sort?: Array<{ id: string; desc: boolean }> | undefined;
};
