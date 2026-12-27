import { defineConfig } from "@lingui/cli";
import { formatter } from "@lingui/format-po";

// Source import on purpose: this config runs during postinstall, before
// workspace packages have been built, so it must not resolve @hvelv/shared.
import { APP_RUNTIME_LOCALE_VALUES } from "../../packages/shared/src/lib/i18n/appLocales";

const macro = {
  jsxPlaceholderAttribute: "_t" as const,
  jsxPlaceholderDefaults: {
    a: "link",
    strong: "bold",
  },
};

export default defineConfig({
  sourceLocale: "en",
  locales: [...APP_RUNTIME_LOCALE_VALUES],
  pseudoLocale: "pseudo-en",
  fallbackLocales: {
    default: "en",
    "pseudo-en": "en",
  },
  format: formatter({ lineNumbers: false, printLinguiId: true }),
  orderBy: "messageId",
  macro,
  catalogs: [
    {
      path: "<rootDir>/locales/{locale}",
      include: [
        "<rootDir>/src",
        "<rootDir>/../../packages/emails/src",
        "<rootDir>/../../packages/shared/src",
      ],
      exclude: ["**/locales/**", "**/node_modules/**", "**/*.stories.{ts,tsx}"],
    },
  ],
  catalogsMergePath: "<rootDir>/locales/generated/{locale}",
  compileNamespace: "es",
});
