import type { I18n } from "@lingui/core";

import {
  APP_RUNTIME_LOCALE_VALUES,
  SOURCE_LOCALE,
  type AppLocale,
} from "@hvelv/shared/lib/i18n/appLocales";

import { loadGeneratedCatalog } from "./loadGeneratedCatalog";

// Sequence guard: rapid A->B switches must not let the slower A win.
let activationSeq = 0;

export async function dynamicActivate(
  i18n: I18n,
  locale: string,
): Promise<AppLocale> {
  let resolved = locale as AppLocale;
  if (!APP_RUNTIME_LOCALE_VALUES.includes(resolved)) {
    console.warn(
      `Invalid locale "${locale}", defaulting to "${SOURCE_LOCALE}"`,
    );
    resolved = SOURCE_LOCALE;
  }
  if (i18n.locale === resolved) {
    return resolved;
  }

  const seq = ++activationSeq;
  const messages = await loadGeneratedCatalog(resolved);
  if (seq !== activationSeq) return i18n.locale as AppLocale;
  i18n.load(resolved, messages);
  i18n.activate(resolved);
  return resolved;
}
