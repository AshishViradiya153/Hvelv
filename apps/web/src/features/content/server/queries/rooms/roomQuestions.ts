import { defined } from "@/lib/defined";

import "server-only";

import {
  asc,
  db,
  desc,
  eq,
  exists,
  fk,
  ilike,
  inArray,
  isNull,
  relatedCount,
  sql,
  type QuestionPriority,
  type QuestionStatus,
  type SQL,
} from "@hvelv/db";
import {
  AnswerStatus,
  dataRoomAnswer,
  dataRoomQuestion,
  User,
  Viewer,
} from "@hvelv/db/schema";
import { boundedPage } from "@hvelv/shared/api/pagination";
import {
  clampListPerPage,
  escapeLikePattern,
} from "@hvelv/shared/lib/listParams";

import type { RoomQuestionFilterParams } from "@/features/content/shared/rooms/roomQuestionFilters";
import { decText } from "@/lib/crypto/encrypt";
import { andAll, orAll } from "@/lib/db/sqlPredicates";
import { roomInOrg } from "@/lib/db/tenancy";

export type { QuestionStatus };
export interface RoomQuestion {
  id: string;
  question: string;
  status: QuestionStatus;
  priority: QuestionPriority;
  isPublished: boolean;
  createdAt: Date;
  viewer: {
    id: string;
    email: string;
    verified?: boolean | undefined;
  } | null;
  user: {
    id: string;
    name: string | null;
    email: string;
  } | null;
  assignedTo: {
    id: string;
    name: string | null;
    email: string;
  } | null;
  _count: {
    answers: number;
  };
  draftAnswer: {
    id: string;
    answer: string;
  } | null;
  publishedAnswer: {
    id: string;
    answer: string;
  } | null;
}
interface RoomQuestionsOptions extends RoomQuestionFilterParams {
  dataroomId: string;
  organizationId: string;
}
type RoomQuestionFilters = Omit<
  RoomQuestionFilterParams,
  "page" | "perPage" | "sort"
>;
function roomQuestionWhere(
  dataroomId: string,
  organizationId: string,
  filters: RoomQuestionFilters,
): SQL {
  const conds: SQL[] = [
    eq(dataRoomQuestion.dataRoomId, dataroomId),
    roomInOrg(dataroomId, organizationId),
  ];
  if (filters.askedViewerId) {
    conds.push(eq(dataRoomQuestion.viewerId, filters.askedViewerId));
  }
  if (filters.askedUserId) {
    conds.push(eq(dataRoomQuestion.userId, filters.askedUserId));
  }
  if (filters.status && filters.status.length > 0) {
    conds.push(inArray(dataRoomQuestion.status, filters.status));
  }
  if (filters.priority && filters.priority.length > 0) {
    conds.push(inArray(dataRoomQuestion.priority, filters.priority));
  }
  if (filters.assignedToId && filters.assignedToId.length > 0) {
    if (filters.assignedToId.includes("unassigned")) {
      if (filters.assignedToId.length === 1) {
        conds.push(isNull(dataRoomQuestion.assignedToId));
      } else {
        const otherIds = filters.assignedToId.filter(
          (id) => id !== "unassigned",
        );
        conds.push(
          orAll(
            isNull(dataRoomQuestion.assignedToId),
            inArray(dataRoomQuestion.assignedToId, otherIds),
          ),
        );
      }
    } else {
      conds.push(inArray(dataRoomQuestion.assignedToId, filters.assignedToId));
    }
  }
  if (filters.isPublished && filters.isPublished.length === 1) {
    conds.push(
      eq(dataRoomQuestion.isPublished, filters.isPublished[0] === "true"),
    );
  }
  if (filters.documentId && filters.documentId.length > 0) {
    conds.push(inArray(dataRoomQuestion.documentId, filters.documentId));
  }
  if (filters.folderId && filters.folderId.length > 0) {
    conds.push(inArray(dataRoomQuestion.nodeId, filters.folderId));
  }
  const useFuzzyAskedBy =
    !filters.askedViewerId &&
    !filters.askedUserId &&
    filters.askedBy &&
    filters.askedBy.trim().length > 0;
  if (useFuzzyAskedBy) {
    const searchTerm = defined(filters.askedBy).trim();
    conds.push(
      orAll(
        exists(
          db
            .select({ one: sql`1` })
            .from(User)
            .where(
              andAll(
                eq(User.id, dataRoomQuestion.userId),
                orAll(
                  ilike(User.email, `%${escapeLikePattern(searchTerm)}%`),
                  ilike(User.name, `%${escapeLikePattern(searchTerm)}%`),
                ),
              ),
            ),
        ),
        exists(
          db
            .select({ one: sql`1` })
            .from(Viewer)
            .where(
              andAll(
                eq(Viewer.id, dataRoomQuestion.viewerId),
                ilike(Viewer.email, `%${escapeLikePattern(searchTerm)}%`),
              ),
            ),
        ),
      ),
    );
  }
  return andAll(...conds);
}
export interface RoomQuestions {
  questions: RoomQuestion[];
  total: number;
}
function buildRoomQuestionOrderBy(
  sort:
    | Array<{
        id: string;
        desc: boolean;
      }>
    | undefined,
): SQL[] {
  const tie = desc(dataRoomQuestion.id);
  const fallback = [desc(dataRoomQuestion.createdAt), tie];
  if (!sort || sort.length === 0) return fallback;

  const parts: SQL[] = [];
  for (const sortItem of sort) {
    const dir = sortItem.desc ? desc : asc;
    switch (sortItem.id) {
      case "question":
        // Question text is encrypted at rest: ordering by ciphertext is
        // random. Skip — createdAt fallback below governs.
        break;
      case "status":
        parts.push(dir(dataRoomQuestion.status));
        break;
      case "priority":
        parts.push(dir(dataRoomQuestion.priority));
        break;
      case "isPublished":
        parts.push(dir(dataRoomQuestion.isPublished));
        break;
      case "createdAt":
        parts.push(dir(dataRoomQuestion.createdAt));
        break;
      case "askedBy":
        parts.push(dir(Viewer.email), dir(User.email));
        break;
      default:
        break;
    }
  }
  return parts.length > 0 ? [...parts, tie] : fallback;
}
async function listRoomQuestionIds(
  where: SQL,
  sort:
    | Array<{
        id: string;
        desc: boolean;
      }>
    | undefined,
  skip: number,
  take: number,
): Promise<string[]> {
  const rows = await db
    .select({ id: dataRoomQuestion.id })
    .from(dataRoomQuestion)
    .leftJoin(Viewer, eq(dataRoomQuestion.viewerId, Viewer.id))
    .leftJoin(User, eq(dataRoomQuestion.userId, User.id))
    .where(where)
    .orderBy(...buildRoomQuestionOrderBy(sort))
    .offset(skip)
    .limit(take);
  return rows.map((row) => row.id);
}
async function fetchNewestAnswers(questionIds: string[]): Promise<
  Map<
    string,
    {
      id: string;
      answer: string;
      status: string;
    }
  >
> {
  const byKey = new Map<
    string,
    {
      id: string;
      answer: string;
      status: string;
    }
  >();
  if (questionIds.length === 0) return byKey;
  const rows = await db.execute<{
    questionId: string;
    id: string;
    answer: string;
    status: string;
  }>(sql`
    SELECT DISTINCT ON ("questionId", "status")
      "questionId", "id", "answer", "status"
    FROM "dataRoomAnswer"
    WHERE "questionId" = ANY(${sql.param(questionIds)}::uuid[])
      AND "status" IN (${sql.join(
        AnswerStatus.enumValues.map((status) => sql`${status}`),
        sql`, `,
      )})
    ORDER BY "questionId", "status", "createdAt" DESC, "id" DESC
  `);
  for (const row of rows.rows) {
    byKey.set(`${row.questionId}:${row.status}`, {
      id: row.id,
      answer: row.answer,
      status: row.status,
    });
  }
  return byKey;
}
async function fetchRoomQuestionsByIds(ids: string[]) {
  if (ids.length === 0) return [];
  const rows = await db.query.dataRoomQuestion.findMany({
    columns: {
      id: true,
      question: true,
      status: true,
      priority: true,
      isPublished: true,
      createdAt: true,
    },
    where: { id: { in: ids } },
    with: {
      Viewer: {
        columns: {
          id: true,
          email: true,
          verified: true,
        },
      },
      User_userId: {
        columns: {
          id: true,
          name: true,
          email: true,
        },
      },
      User_assignedToId: {
        columns: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
    extras: {
      answersCount: (t) =>
        relatedCount(
          dataRoomAnswer,
          sql`${fk(dataRoomAnswer.questionId)} = ${t.id}`,
        ),
    },
  });
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.flatMap((id) => {
    const row = byId.get(id);
    return row ? [row] : [];
  });
}
export const getRoomQuestions = async (
  params: RoomQuestionsOptions,
): Promise<RoomQuestions> => {
  const {
    dataroomId,
    organizationId,
    status,
    priority,
    assignedToId,
    isPublished,
    documentId,
    folderId,
    askedBy,
    askedViewerId,
    askedUserId,
    page = 1,
    perPage: requestedPerPage = 10,
    sort,
  } = params;
  const perPage = clampListPerPage(requestedPerPage, {
    defaultPerPage: 10,
    maxPerPage: 100,
  });
  const where = roomQuestionWhere(dataroomId, organizationId, {
    status,
    priority,
    assignedToId,
    isPublished,
    documentId,
    folderId,
    askedBy,
    askedViewerId,
    askedUserId,
  });
  const window = boundedPage(page, perPage);
  const [ids, total] = await Promise.all([
    listRoomQuestionIds(where, sort, window.offset, perPage),
    db.$count(dataRoomQuestion, where),
  ]);
  const [questionsResult, newestAnswers] = await Promise.all([
    fetchRoomQuestionsByIds(ids),
    fetchNewestAnswers(ids),
  ]);
  const questions = questionsResult.map((q): RoomQuestion => {
    const draftAnswer = newestAnswers.get(`${q.id}:DRAFT`) ?? null;
    const publishedAnswer = newestAnswers.get(`${q.id}:PUBLISHED`) ?? null;
    return {
      id: q.id,
      question: decText(q.question),
      status: q.status,
      priority: q.priority,
      isPublished: q.isPublished,
      createdAt: q.createdAt,
      viewer: q.Viewer,
      user: q.User_userId,
      assignedTo: q.User_assignedToId,
      _count: {
        answers: q.answersCount,
      },
      draftAnswer: draftAnswer
        ? {
            id: draftAnswer.id,
            answer: decText(draftAnswer.answer),
          }
        : null,
      publishedAnswer: publishedAnswer
        ? {
            id: publishedAnswer.id,
            answer: decText(publishedAnswer.answer),
          }
        : null,
    };
  });
  return { questions, total };
};
