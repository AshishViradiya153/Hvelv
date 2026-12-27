/* @license Enterprise */

import "server-only";

import { db, sql } from "@hvelv/db";
import { dataRoomQuestion } from "@hvelv/db/schema";

import {
  publishedQuestionFilter,
  type PublishedQAOptions,
} from "./publishedQa";

/** Exists-query: far cheaper than fetching all Q&A. */
export async function hasPublishedQA(
  params: PublishedQAOptions,
): Promise<boolean> {
  const { dataroomId } = params;

  const [row] = await db
    .select({ one: sql`1` })
    .from(dataRoomQuestion)
    .where(
      publishedQuestionFilter(
        dataRoomQuestion,
        dataroomId,
        params.excludedQuestionIds,
      ),
    )
    .limit(1);

  return Boolean(row);
}
