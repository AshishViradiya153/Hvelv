import "server-only";

import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

import { appDigest } from "@/features/auth/server/utils/signing";

import {
  DEFAULT_UI_PREFERENCES,
  UI_PREFERENCES_COOKIE,
  uiPreferencesSchema,
  type UiPreferences,
  type UiPreferencesPatch,
} from "./uiPreferences";

function sign(payload: string): string {
  return appDigest("hvelv-ui-prefs:v1", payload);
}

function signaturesMatch(a: string, b: string): boolean {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

export function encodeUiPreferences(value: UiPreferences): string {
  const payload = Buffer.from(JSON.stringify(value), "utf8").toString(
    "base64url",
  );
  return `${payload}.${sign(payload)}`;
}

function decodeUiPreferences(raw: string | undefined): UiPreferences | null {
  if (!raw) return null;
  const [payload, signature, ...rest] = raw.split(".");
  if (!payload || !signature || rest.length > 0) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(payload)) return null;
  if (!/^[0-9a-f]{64}$/.test(signature)) return null;
  if (!signaturesMatch(sign(payload), signature)) return null;
  try {
    const parsed = uiPreferencesSchema.safeParse(
      JSON.parse(Buffer.from(payload, "base64url").toString("utf8")),
    );
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function readUiPreferences(): Promise<UiPreferences> {
  const jar = await cookies();
  return (
    decodeUiPreferences(jar.get(UI_PREFERENCES_COOKIE)?.value) ??
    DEFAULT_UI_PREFERENCES
  );
}

export function mergeUiPreferences(
  current: UiPreferences,
  patch: UiPreferencesPatch,
): UiPreferences {
  return {
    version: 1,
    theme: patch.theme ?? current.theme,
    sidebarBehavior: patch.sidebarBehavior ?? current.sidebarBehavior,
  };
}
