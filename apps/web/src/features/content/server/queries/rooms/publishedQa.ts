import "server-only";

import {
  and,
  asc,
  count,
  db,
  eq,
  exists,
  inArray,
  sql,
  type AnyColumn,
  type SQL,
} from "@hvelv/db";
import { dataRoomAnswer, dataRoomQuestion } from "@hvelv/db/schema";
import { clampListPerPage } from "@hvelv/shared/lib/listParams";

import {
  decodeCursor,
  encodeCursor,
  keysetCondition,
} from "@/lib/api/cursorPage";
import { buildCursorScope } from "@/lib/api/scopedCursor";
import { decText } from "@/lib/crypto/encrypt";
import { andAll } from "@/lib/db/sqlPredicates";

export interface PublishedQAAnswer {
  id: string;
  answer: string;
  createdAt: Date;
}

export interface PublishedQA {
  id: string;
  question: string;
  /** The first answers, oldest first. Use `answersCursor` for the rest. */
  answers: PublishedQAAnswer[];
  /** Published answers on the question, including the ones not sent yet. */
  answerCount: number;
  /** Continues the thread after the last previewed answer; null when done. */
  answersCursor: string | null;
  createdAt: Date;
}

export interface PublishedQAOptions {
  dataroomId: string;
  /** Questions this viewer may not see (see hiddenPublishedQuestionIds). */
  excludedQuestionIds: readonly string[];
}

export interface PublishedQAPage {
  publishedQA: PublishedQA[];
  /** Published questions in the room, across every page. */
  total: number;
  /** Continues after the last question in this page; null when done. */
  nextCursor: string | null;
}

export interface PublishedAnswerPage {
  answers: PublishedQAAnswer[];
  hasMore: boolean;
  /** Continues the thread after the last answer in this page. */
  nextCursor: string | null;
}

const PUBLISHED_QA_PAGE_SIZE = 50;
function publishedQaCursorScope(
  dataroomId: string,
  excludedQuestionIds?: readonly string[] | undefined,
): string {
  // Hash the scope: raw excluded IDs would leak via the cursor payload.
  return buildCursorScope("published-qa", {
    dataroomId,
    excludedQuestionIds: (excludedQuestionIds ?? []).slice().sort(),
  });
}

/** Answers are scoped to their question: a cursor from another thread is a 400. */
function answerCursorScope(questionId: string): string {
  return buildCursorScope("published-qa-answers", { questionId });
}

const DAY_MS = 24 * 60 * 60 * 1_000;

/** Day-aligned expiry: re-minting a position yields the identical cursor string. */
function answerCursorTtlMs(): number {
  const alignedExp =
    Math.floor(Date.now() / DAY_MS) * DAY_MS + DAY_MS + 30 * DAY_MS;
  return alignedExp - Date.now();
}
/** Answers sent with the list; the rest are one click away. */
const ANSWERS_PREVIEW = 3;
const ANSWERS_PAGE_SIZE = 20;
const ANSWERS_PAGE_MAX = 50;

/** A published question has at least one published answer; row query and count share the predicate. */
export function publishedQuestionFilter(
  question: {
    id: AnyColumn;
    dataRoomId: AnyColumn;
    isPublished: AnyColumn;
  },
  dataroomId: string,
  excludedQuestionIds: readonly string[],
): SQL {
  return andAll(
    eq(question.dataRoomId, dataroomId),
    eq(question.isPublished, true),
    // One array parameter, however many questions are withheld.
    ...(excludedQuestionIds.length > 0
      ? [
          sql`${question.id} <> ALL(${sql.param([...excludedQuestionIds])}::uuid[])`,
        ]
      : []),
    exists(
      db
        .select({ one: sql`1` })
        .from(dataRoomAnswer)
        .where(
          and(
            eq(dataRoomAnswer.questionId, question.id),
            eq(dataRoomAnswer.status, "PUBLISHED"),
          ),
        ),
    ),
  );
}

function toPublishedAnswer(row: {
  id: string;
  answer: string;
  createdAt: Date;
}): PublishedQAAnswer {
  return {
    id: row.id,
    answer: decText(row.answer),
    createdAt: row.createdAt,
  };
}

/** DRAFT answers are never exposed. */
export async function getPublishedQA(
  params: PublishedQAOptions & { cursor?: string | undefined },
): Promise<PublishedQAPage> {
  const { dataroomId, excludedQuestionIds } = params;
  const cursorScope = publishedQaCursorScope(dataroomId, excludedQuestionIds);
  const after = decodeCursor(cursorScope, params.cursor, "date");

  const rows = await db.query.dataRoomQuestion.findMany({
    columns: { id: true, question: true, createdAt: true },
    where: {
      RAW: (t) =>
        after
          ? andAll(
              publishedQuestionFilter(t, dataroomId, excludedQuestionIds),
              keysetCondition(t.createdAt, t.id, after, "desc"),
            )
          : publishedQuestionFilter(t, dataroomId, excludedQuestionIds),
    },
    with: {
      dataRoomAnswers: {
        columns: { id: true, answer: true, createdAt: true },
        where: { status: "PUBLISHED" },
        orderBy: { createdAt: "asc", id: "asc" },
        limit: ANSWERS_PREVIEW,
      },
    },
    orderBy: { createdAt: "desc", id: "desc" },
    limit: PUBLISHED_QA_PAGE_SIZE + 1,
  });
  const hasMore = rows.length > PUBLISHED_QA_PAGE_SIZE;
  const questions = hasMore ? rows.slice(0, PUBLISHED_QA_PAGE_SIZE) : rows;
  const lastQuestion = questions.at(-1);

  const questionIds = questions.map((q) => q.id);
  const counts =
    questionIds.length > 0
      ? await db
          .select({
            questionId: dataRoomAnswer.questionId,
            total: count(),
          })
          .from(dataRoomAnswer)
          .where(
            andAll(
              inArray(dataRoomAnswer.questionId, questionIds),
              eq(dataRoomAnswer.status, "PUBLISHED"),
            ),
          )
          .groupBy(dataRoomAnswer.questionId)
      : [];
  const countByQuestion = new Map(
    counts.map((row) => [row.questionId, row.total]),
  );

  const publishedQA = questions.map((q) => {
    const answers = q.dataRoomAnswers.map(toPublishedAnswer);
    const answerCount = countByQuestion.get(q.id) ?? answers.length;
    const last = answers.at(-1);

    return {
      id: q.id,
      question: decText(q.question),
      answers,
      answerCount,
      answersCursor:
        answerCount > answers.length && last
          ? encodeCursor(
              answerCursorScope(q.id),
              { at: last.createdAt, id: last.id },
              { ttlMs: answerCursorTtlMs() },
            )
          : null,
      createdAt: q.createdAt,
    };
  });

  const total = await db.$count(
    dataRoomQuestion,
    publishedQuestionFilter(dataRoomQuestion, dataroomId, excludedQuestionIds),
  );

  return {
    publishedQA,
    total,
    nextCursor:
      hasMore && lastQuestion
        ? encodeCursor(cursorScope, {
            at: lastQuestion.createdAt,
            id: lastQuestion.id,
          })
        : null,
  };
}

/** Oldest-first keyset page so a newly published answer cannot shift it. */
export async function getPublishedAnswers(params: {
  dataroomId: string;
  questionId: string;
  /** Same exclusion as the list: a hidden question's thread is not found. */
  excludedQuestionIds: readonly string[];
  cursor?: string | undefined;
  limit?: number | undefined;
}): Promise<PublishedAnswerPage | null> {
  const { dataroomId, questionId, cursor } = params;
  if (params.excludedQuestionIds.includes(questionId)) return null;
  const limit = clampListPerPage(params.limit, {
    defaultPerPage: ANSWERS_PAGE_SIZE,
    maxPerPage: ANSWERS_PAGE_MAX,
  });

  const question = await db.query.dataRoomQuestion.findFirst({
    columns: { id: true },
    where: { id: questionId, dataRoomId: dataroomId, isPublished: true },
  });
  if (!question) return null;

  const after = decodeCursor(answerCursorScope(questionId), cursor, "date");

  const conds = [
    eq(dataRoomAnswer.questionId, questionId),
    eq(dataRoomAnswer.status, "PUBLISHED" as const),
  ];
  if (after) {
    conds.push(
      keysetCondition(
        dataRoomAnswer.createdAt,
        dataRoomAnswer.id,
        after,
        "asc",
      ),
    );
  }

  const rows = await db
    .select({
      id: dataRoomAnswer.id,
      answer: dataRoomAnswer.answer,
      createdAt: dataRoomAnswer.createdAt,
    })
    .from(dataRoomAnswer)
    .where(andAll(...conds))
    .orderBy(asc(dataRoomAnswer.createdAt), asc(dataRoomAnswer.id))
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page.at(-1);

  return {
    answers: page.map(toPublishedAnswer),
    hasMore,
    nextCursor:
      hasMore && last
        ? encodeCursor(
            answerCursorScope(questionId),
            { at: last.createdAt, id: last.id },
            { ttlMs: answerCursorTtlMs() },
          )
        : null,
  };
}
