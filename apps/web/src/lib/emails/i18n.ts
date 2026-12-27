import "server-only";

import { setupI18n, type I18n } from "@lingui/core";
import { compileMessage } from "@lingui/message-utils/compileMessage";

import { db, inArray, sql } from "@hvelv/db";
import { User, UserPreferences } from "@hvelv/db/schema";
import {
  SOURCE_LOCALE,
  type AppLocale,
} from "@hvelv/shared/lib/i18n/appLocales";
import { intlLocale } from "@hvelv/shared/lib/i18n/intlLocale";

import { chunkArray, mapWithConcurrency } from "@/lib/async/mapWithConcurrency";
import { loadGeneratedCatalog } from "@/lib/i18n/loadGeneratedCatalog";
import { normalizeLocale } from "@/lib/i18n/normalizeLocale";
import { detectHour12 } from "@/lib/localization/formatPrefs";
import { tzFromPrefsServer } from "@/lib/localization/tz";

type EmailPrefsLookup = {
  userId?: string | null | undefined;
  email?: string | null | undefined;
};

function resolveHour12(
  timeFormat: string | null | undefined,
  locale: AppLocale,
): boolean {
  if (timeFormat === "hour24") return false;
  if (timeFormat === "hour12") return true;
  return detectHour12(intlLocale(locale));
}

async function emailPrefsFor(
  options?: EmailPrefsLookup,
): Promise<{ locale: AppLocale; timeZone: string; hour12: boolean }> {
  let userId = options?.userId ?? null;

  if (!userId && options?.email) {
    const normalizedEmail = options.email.trim().toLowerCase();
    const user = await db.query.User.findFirst({
      columns: { id: true },
      where: { RAW: (t) => sql`lower(${t.email}) = ${normalizedEmail}` },
    });
    userId = user?.id ?? null;
  }

  const prefs = userId
    ? await db.query.UserPreferences.findFirst({
        columns: { language: true, timezone: true, timeFormat: true },
        where: { userId },
      })
    : undefined;

  const locale = prefs?.language?.trim()
    ? normalizeLocale(prefs.language)
    : SOURCE_LOCALE;
  return {
    locale,
    timeZone: tzFromPrefsServer({ timezone: prefs?.timezone ?? null }),
    hour12: resolveHour12(prefs?.timeFormat, locale),
  };
}

export async function emailI18n(
  locale: AppLocale = SOURCE_LOCALE,
): Promise<I18n> {
  const messages = await loadGeneratedCatalog(locale);
  const i18n = setupI18n({
    locale,
    messages: { [locale]: messages },
  });
  i18n.setMessagesCompiler(compileMessage);
  i18n.activate(locale);
  return i18n;
}

export async function emailI18nAndTimeZone(
  options?: EmailPrefsLookup,
): Promise<{ i18n: I18n; timeZone: string; hour12: boolean }> {
  const { locale, timeZone, hour12 } = await emailPrefsFor(options);
  return { i18n: await emailI18n(locale), timeZone, hour12 };
}

export async function emailI18nFor(options?: EmailPrefsLookup): Promise<I18n> {
  return (await emailI18nAndTimeZone(options)).i18n;
}

export type ResolvedEmailPrefs = {
  userId: string | null;
  locale: AppLocale;
  timeZone: string;
  hour12: boolean;
};

const PREFS_CHUNK = 500;

export async function resolveEmailPrefsByEmail(
  emails: string[],
): Promise<Map<string, ResolvedEmailPrefs>> {
  const unique = [...new Set(emails.map((e) => e.trim()).filter(Boolean))];
  const out = new Map<string, ResolvedEmailPrefs>();
  if (unique.length === 0) return out;

  const chunks = chunkArray(unique, PREFS_CHUNK);

  async function resolveChunk(
    chunk: string[],
  ): Promise<Array<[string, ResolvedEmailPrefs]>> {
    const lowerChunk = chunk.map((e) => e.toLowerCase());

    const users = await db
      .select({ id: User.id, email: User.email })
      .from(User)
      .where(inArray(sql`lower(${User.email})`, lowerChunk));

    const userIdByLowerEmail = new Map<string, string>();
    for (const u of users) {
      userIdByLowerEmail.set(u.email.toLowerCase(), u.id);
    }

    const userIds = [...new Set(users.map((u) => u.id))];
    const prefsByUser = new Map<
      string,
      {
        language: string | null;
        timezone: string | null;
        timeFormat: string | null;
      }
    >();
    if (userIds.length > 0) {
      const prefsRows = await db
        .select({
          userId: UserPreferences.userId,
          language: UserPreferences.language,
          timezone: UserPreferences.timezone,
          timeFormat: UserPreferences.timeFormat,
        })
        .from(UserPreferences)
        .where(inArray(UserPreferences.userId, userIds));
      for (const p of prefsRows) {
        prefsByUser.set(p.userId, {
          language: p.language,
          timezone: p.timezone,
          timeFormat: p.timeFormat,
        });
      }
    }

    return chunk.map((email) => {
      const userId = userIdByLowerEmail.get(email.toLowerCase()) ?? null;
      const prefs = userId ? prefsByUser.get(userId) : undefined;
      const locale =
        prefs?.language?.trim() != null && prefs.language.trim()
          ? normalizeLocale(prefs.language)
          : SOURCE_LOCALE;
      return [
        email,
        {
          userId,
          locale,
          timeZone: tzFromPrefsServer({ timezone: prefs?.timezone ?? null }),
          hour12: resolveHour12(prefs?.timeFormat, locale),
        },
      ] as [string, ResolvedEmailPrefs];
    });
  }

  const resolved = await mapWithConcurrency(chunks, 3, resolveChunk);
  for (const entries of resolved) {
    for (const [email, prefs] of entries) out.set(email, prefs);
  }

  return out;
}
