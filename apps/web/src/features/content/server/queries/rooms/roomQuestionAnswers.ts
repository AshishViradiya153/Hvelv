/* @license Enterprise */
import "server-only";

import { db, eq } from "@hvelv/db";
import { dataRoomAnswer } from "@hvelv/db/schema";
import { boundedPage } from "@hvelv/shared/api/pagination";
import { clampListPerPage } from "@hvelv/shared/lib/listParams";

import { decText } from "@/lib/crypto/encrypt";

interface RoomAnswer {
  id: string;
  answer: string;
  status: "DRAFT" | "PUBLISHED";
  createdAt: Date;
  updatedAt: Date;
  publishedAt: Date | null;
  user: {
    id: string;
    name: string | null;
    email: string;
  };
}
interface RoomQuestionAnswersOptions {
  dataroomId: string;
  questionId: string;
  organizationId: string;
  page: number;
  perPage: number;
}
export interface RoomQuestionAnswers {
  answers: RoomAnswer[];
  total: number;
}
function mapAnswerRow(row: {
  id: string;
  answer: string;
  status: "DRAFT" | "PUBLISHED";
  createdAt: Date;
  updatedAt: Date;
  publishedAt: Date | null;
  User: {
    id: string;
    name: string | null;
    email: string;
  } | null;
}): RoomAnswer {
  return {
    id: row.id,
    answer: decText(row.answer),
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    publishedAt: row.publishedAt,
    user: row.User ?? { id: "", name: null, email: "" },
  };
}
export async function getRoomQuestionAnswers(
  params: RoomQuestionAnswersOptions,
): Promise<RoomQuestionAnswers> {
  const { dataroomId, questionId, organizationId, page, perPage } = params;
  const clampedPerPage = clampListPerPage(perPage, {
    defaultPerPage: 10,
    maxPerPage: 100,
  });
  const question = await db.query.dataRoomQuestion.findFirst({
    columns: { id: true },
    where: { id: questionId, dataRoomId: dataroomId },
    with: {
      dataRoom: {
        columns: { organizationId: true },
      },
    },
  });
  if (!question || question.dataRoom.organizationId !== organizationId) {
    return { answers: [], total: 0 };
  }
  const skip = boundedPage(page, clampedPerPage).offset;
  const [answers, total] = await Promise.all([
    db.query.dataRoomAnswer.findMany({
      columns: {
        id: true,
        answer: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        publishedAt: true,
      },
      where: { questionId },
      with: {
        User: {
          columns: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: "asc", id: "asc" },
      offset: skip,
      limit: clampedPerPage,
    }),
    db.$count(dataRoomAnswer, eq(dataRoomAnswer.questionId, questionId)),
  ]);
  return { answers: answers.map(mapAnswerRow), total };
}
