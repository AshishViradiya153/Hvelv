import { msg } from "@lingui/core/macro";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import type { RoomQuestion } from "@/features/content/server";
import { getApiRoomQuestionsUrl } from "@/lib/utils/routes/apiRoutes";

export function askerLabel(question: RoomQuestion, translate: MsgTr): string {
  if (question.viewer?.email) return question.viewer.email;
  if (question.user) return question.user.name || question.user.email;
  return translate(msg`Unknown`);
}

/** One row per asker on this page. */
function askerGroupKey(question: RoomQuestion): string {
  // Immutable ids first: emails change and their casing is not stable.
  if (question.viewer?.id) return `v:${question.viewer.id}`;
  if (question.user?.id) return `u:${question.user.id}`;
  if (question.viewer?.email) return `v-email:${question.viewer.email}`;
  if (question.user?.email) return `u-email:${question.user.email}`;
  return `q:${question.id}`;
}

export interface AskerGroup {
  key: string;
  latest: RoomQuestion;
  count: number;
  /** Precomputed search haystack so filtering is O(groups), not O(groups×rows). */
  searchText: string;
}

export function groupQuestionsByAsker(
  items: RoomQuestion[],
  translate: MsgTr,
): AskerGroup[] {
  const ts = (question: RoomQuestion): number => {
    const created: unknown = question.createdAt;
    const parsed =
      created instanceof Date
        ? created.getTime()
        : typeof created === "string"
          ? Date.parse(created)
          : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const map = new Map<
    string,
    {
      latest: RoomQuestion;
      latestTs: number;
      count: number;
      searchText: string;
    }
  >();
  for (const question of items) {
    const key = askerGroupKey(question);
    const time = ts(question);
    const hay =
      `${question.question} ${askerLabel(question, translate)}`.toLowerCase();
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        latest: question,
        latestTs: time,
        count: 1,
        searchText: hay,
      });
      continue;
    }
    existing.count += 1;
    existing.searchText += `\n${hay}`;
    if (time > existing.latestTs) {
      existing.latest = question;
      existing.latestTs = time;
    }
  }
  const groups: AskerGroup[] = [...map.entries()].map(
    ([key, { latest, count, searchText }]) => ({
      key,
      latest,
      count,
      searchText,
    }),
  );
  groups.sort((a, b) => ts(b.latest) - ts(a.latest));
  return groups;
}

export function buildAskerHistoryUrl(params: {
  organizationSlug: string;
  dataRoomId: string;
  askedViewerId?: string | undefined;
  askedUserId?: string | undefined;
  perPage: number;
}): string | null {
  const { organizationSlug, dataRoomId, askedViewerId, askedUserId, perPage } =
    params;
  if (!askedViewerId && !askedUserId) return null;

  const qs = new URLSearchParams();
  if (askedViewerId) qs.set("askedViewerId", askedViewerId);
  if (askedUserId) qs.set("askedUserId", askedUserId);
  qs.set("page", "1");
  qs.set("perPage", String(perPage));
  qs.set("sort", JSON.stringify([{ id: "createdAt", desc: true }]));

  const base = getApiRoomQuestionsUrl(organizationSlug, dataRoomId);
  return `${base}?${qs.toString()}`;
}
