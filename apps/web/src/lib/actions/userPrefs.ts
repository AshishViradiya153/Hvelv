"use server";

import { cookies } from "next/headers";
import { z } from "zod";

import { db } from "@hvelv/db";
import { UserPreferences } from "@hvelv/db/schema";
import type { AppLocale } from "@hvelv/shared/lib/i18n/appLocales";

import {
  withActionAuth,
  type ActionContext,
  type ActionOutcome,
} from "@/features/auth/server/flows/actionMiddleware";
import { roomNewContentPolicyEnum } from "@/features/datarooms/server/rooms/newContentPolicy";
import type { DataroomNewContentPolicy } from "@/features/datarooms/shared/rooms/newContentPolicyTypes";
import { isValidLocale, normalizeLocale } from "@/lib/i18n/normalizeLocale";
import {
  DATE_FORMAT_PREFS,
  isDateFormatPref,
  isTimeFormatPref,
  TIME_FORMAT_PREFS,
} from "@/lib/localization/formatPrefs";
import {
  isValidIanaTz,
  normalizeTimeZone,
  SYSTEM_TIMEZONE_SENTINEL,
} from "@/lib/localization/tz";
import {
  UI_PREFERENCES_COOKIE,
  uiPreferencesPatchSchema,
} from "@/lib/user-preferences/uiPreferences";
import {
  encodeUiPreferences,
  mergeUiPreferences,
  readUiPreferences,
} from "@/lib/user-preferences/uiPreferencesCookie";

const zLanguagePreferenceField = z
  .custom<AppLocale>(
    (value) => typeof value === "string" && isValidLocale(value),
  )
  .nullable();

const updateUserPrefsSchema = z.object({
  // "system"/null = follow-device (stored null); zones canonicalized.
  timezone: z
    .string()
    .optional()
    .nullable()
    .refine(
      (tz) =>
        tz === null ||
        tz === undefined ||
        tz.trim().toLowerCase() === SYSTEM_TIMEZONE_SENTINEL ||
        isValidIanaTz(tz),
      {
        error: "Invalid IANA time zone",
      },
    )
    .transform((tz) =>
      tz === null || tz === undefined ? tz : (normalizeTimeZone(tz) ?? null),
    ),
  language: zLanguagePreferenceField.optional(),
  dateFormat: z
    .enum(DATE_FORMAT_PREFS)
    .nullable()
    .optional()
    .transform((v) => (v === "system" ? null : v)),
  timeFormat: z
    .enum(TIME_FORMAT_PREFS)
    .nullable()
    .optional()
    .transform((v) => (v === "system" ? null : v)),
  dataroomNewContentPermissionPolicy: roomNewContentPolicyEnum
    .optional()
    .nullable(),
});

interface UserPrefsUpdateOptions {
  timezone?: string | null | undefined;
  language?: string | null | undefined;
  dateFormat?: string | null | undefined;
  timeFormat?: string | null | undefined;
  dataroomNewContentPermissionPolicy?:
    DataroomNewContentPolicy | null | undefined;
}

export async function updateUserPrefs(
  params: UserPrefsUpdateOptions,
): Promise<ActionOutcome<void>> {
  return withActionAuth<UserPrefsUpdateOptions, void>(
    async (context: ActionContext) => {
      const { user } = context;

      const validated = updateUserPrefsSchema.parse(params);

      const canonicalLanguage =
        validated.language !== undefined && validated.language !== null
          ? normalizeLocale(validated.language)
          : validated.language === null
            ? null
            : undefined;

      await db
        .insert(UserPreferences)
        .values({
          userId: user.id,
          timezone: validated.timezone ?? null,
          language:
            validated.language === undefined
              ? null
              : (canonicalLanguage ?? null),
          dateFormat: validated.dateFormat ?? null,
          timeFormat: validated.timeFormat ?? null,
          dataroomNewContentPermissionPolicy:
            validated.dataroomNewContentPermissionPolicy ?? "AUTO_INCLUDE",
        })
        .onConflictDoUpdate({
          target: UserPreferences.userId,
          set: {
            ...(validated.timezone !== undefined && {
              timezone: validated.timezone,
            }),
            ...(validated.language !== undefined && {
              language: canonicalLanguage ?? null,
            }),
            ...(validated.dateFormat !== undefined && {
              dateFormat: validated.dateFormat,
            }),
            ...(validated.timeFormat !== undefined && {
              timeFormat: validated.timeFormat,
            }),
            ...(validated.dataroomNewContentPermissionPolicy !== undefined && {
              dataroomNewContentPermissionPolicy:
                validated.dataroomNewContentPermissionPolicy ?? "AUTO_INCLUDE",
            }),
            updatedAt: new Date(),
          },
        });

      // Client prefs are updated optimistically via UserPreferencesProvider
      // (cache write without revalidation). Do not revalidatePath("/", "layout").

      return {
        success: true,
        data: undefined,
      };
    },
  )(params);
}

export async function updateUiPreferences(
  patch: unknown,
): Promise<{ success: boolean }> {
  const outcome = await withActionAuth<{ patch: unknown }, void>(
    async (_context: ActionContext, params: { patch: unknown }) => {
      const validated = uiPreferencesPatchSchema.parse(params.patch);
      const current = await readUiPreferences();
      const next = mergeUiPreferences(current, validated);
      const jar = await cookies();
      jar.set(UI_PREFERENCES_COOKIE, encodeUiPreferences(next), {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
      });
      return { success: true, data: undefined };
    },
  )({ patch });
  return { success: outcome.success };
}

export async function getUserPrefs(): Promise<
  ActionOutcome<{
    timezone: string | null;
    language: string | null;
    dateFormat: string | null;
    timeFormat: string | null;
    dataroomNewContentPermissionPolicy: DataroomNewContentPolicy;
  }>
> {
  return withActionAuth<
    Record<string, never>,
    {
      timezone: string | null;
      language: string | null;
      dateFormat: string | null;
      timeFormat: string | null;
      dataroomNewContentPermissionPolicy: DataroomNewContentPolicy;
    }
  >(async (context: ActionContext) => {
    const { user } = context;

    const preferences = await db.query.UserPreferences.findFirst({
      columns: {
        timezone: true,
        language: true,
        dateFormat: true,
        timeFormat: true,
        dataroomNewContentPermissionPolicy: true,
      },
      where: { userId: user.id },
    });

    return {
      success: true,
      data: {
        // Canonicalized; invalid stored value reads as follow-system (null).
        timezone: preferences?.timezone
          ? (normalizeTimeZone(preferences.timezone) ?? null)
          : null,
        language:
          preferences?.language != null
            ? normalizeLocale(preferences.language)
            : null,
        dateFormat: isDateFormatPref(preferences?.dateFormat)
          ? preferences.dateFormat
          : null,
        timeFormat: isTimeFormatPref(preferences?.timeFormat)
          ? preferences.timeFormat
          : null,
        dataroomNewContentPermissionPolicy: roomNewContentPolicyEnum.parse(
          preferences?.dataroomNewContentPermissionPolicy ?? "AUTO_INCLUDE",
        ),
      },
    };
  })({});
}
