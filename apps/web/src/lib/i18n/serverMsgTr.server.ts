import "server-only";

import { setupI18n } from "@lingui/core";
import { compileMessage } from "@lingui/message-utils/compileMessage";

import { SOURCE_LOCALE } from "@hvelv/shared/lib/i18n/appLocales";
import { msgTr, type MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { getServerLinguiCatalog } from "@/lib/i18n/serverLingui";

import { loadGeneratedCatalog } from "./loadGeneratedCatalog";

export type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

export async function serverMsgTranslator(): Promise<MsgTr> {
  const { i18n } = await getServerLinguiCatalog();
  return msgTr(i18n);
}

let sourceTranslatorPromise: Promise<MsgTr> | null = null;

/** Canonical source-locale translator for DB seed materialization. */
export function sourceMsgTranslator(): Promise<MsgTr> {
  sourceTranslatorPromise ??= (async () => {
    const messages = await loadGeneratedCatalog(SOURCE_LOCALE);
    const i18n = setupI18n({
      locale: SOURCE_LOCALE,
      messages: { [SOURCE_LOCALE]: messages },
    });
    i18n.setMessagesCompiler(compileMessage);
    i18n.activate(SOURCE_LOCALE);
    return msgTr(i18n);
  })();
  return sourceTranslatorPromise;
}
