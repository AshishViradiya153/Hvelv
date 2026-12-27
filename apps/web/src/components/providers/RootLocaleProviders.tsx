import "server-only";

import { setI18n } from "@lingui/react/server";

import { getServerLinguiCatalog } from "@/lib/i18n/serverLingui";

import { ServerProviders } from "./ServerProviders";

export async function RootLocaleProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  const { locale, messages, i18n } = await getServerLinguiCatalog();
  setI18n(i18n);

  return (
    <ServerProviders lingui={{ locale, messages }}>{children}</ServerProviders>
  );
}
