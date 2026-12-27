import type { Metadata, Viewport } from "next";

import {
  localeToHtmlDir,
  localeToHtmlLang,
} from "@hvelv/shared/lib/i18n/localeToHtmlLang";
import { Toaster } from "@hvelv/ui/components/sonner";

import { SkipLink } from "@/components/common/SkipLink";
import { NavProgress } from "@/components/providers/NavProgress";
import { RootLocaleProviders } from "@/components/providers/RootLocaleProviders";
import {
  productMetaDescription,
  productMetaTitle,
} from "@/lib/i18n/productMetaMessages";
import { getServerLinguiCatalog } from "@/lib/i18n/serverLingui";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { readUiPreferences } from "@/lib/user-preferences/uiPreferencesCookie";
import { constructMetadata } from "@/lib/utils/misc/metadata";
import { fontInter } from "@/styles/fonts";

import "@hvelv/ui/globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const [{ locale }, tr] = await Promise.all([
    getServerLinguiCatalog(),
    serverMsgTranslator(),
  ]);

  const base = constructMetadata({
    locale,
    description: tr(productMetaDescription),
  });

  return {
    ...base,
    title: {
      default: tr(productMetaTitle),
      template: `%s | Hvelv`,
    },
    appleWebApp: {
      title: "Hvelv",
    },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafafa" },
    { media: "(prefers-color-scheme: dark)", color: "#080808" },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [{ locale }, uiPreferences] = await Promise.all([
    getServerLinguiCatalog(),
    readUiPreferences(),
  ]);
  const themeClass =
    uiPreferences.theme === "system" ? undefined : uiPreferences.theme;

  return (
    <html
      lang={localeToHtmlLang(locale)}
      dir={localeToHtmlDir(locale)}
      className={themeClass}
      suppressHydrationWarning
    >
      <body className={fontInter.variable}>
        <SkipLink />
        <RootLocaleProviders>
          <NavProgress />
          {children}
          <Toaster />
        </RootLocaleProviders>
      </body>
    </html>
  );
}
