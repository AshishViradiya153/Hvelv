import tanstackQuery from "@tanstack/eslint-plugin-query";
import lingui from "eslint-plugin-lingui";

import { linguiNoUnlocalizedStringsConfig } from "@hvelv/eslint-config/lingui";
import { nextJsConfig } from "@hvelv/eslint-config/next-js";

import boundaryRules from "./eslint-rules/boundaries.mjs";

// Banned legacy import paths from merged/renamed modules. Each rule's
// message states the canonical location.
const deadModulePatterns = [
  {
    group: ["@/utils", "@/utils/*"],
    message: "utils/ was consolidated into lib/. Use @/lib/i18n for i18n.",
  },
  {
    group: ["@/lib/audit-log", "@/lib/audit-log/*"],
    message: "Use @/lib/audit-logs (plural) - folders were merged.",
  },
  {
    group: ["@/lib/org", "@/lib/org/*"],
    message: "Use @/lib/organization - folders were merged.",
  },
  {
    group: [
      "@/lib/api/handlers/organization",
      "@/lib/api/handlers/organization/*",
    ],
    message:
      "Use @/lib/api/handlers/organizations/handlers - handler folders were merged.",
  },
  {
    group: ["@/lib/tags", "@/lib/tags/*"],
    message: "Tags moved to @/features/tags (server/*, components/*, hooks/*).",
  },
  // P2 migration: retired layer-first locations. Import from the feature
  // barrel or new deep path instead.
  {
    group: [
      "@/lib/documents",
      "@/lib/documents/*",
      "@/lib/folders",
      "@/lib/folders/*",
      "@/lib/links",
      "@/lib/links/*",
      "@/lib/dataroom",
      "@/lib/dataroom/*",
      "@/lib/dataroom-analytics",
      "@/lib/dataroom-analytics/*",
      "@/lib/agreements",
      "@/lib/agreements/*",
      "@/lib/content",
      "@/lib/content/*",
      "@/lib/nodes",
      "@/lib/nodes/*",
      "@/lib/link-invitations",
      "@/lib/link-invitations/*",
      "@/lib/link-presets",
      "@/lib/link-presets/*",
      "@/lib/link-permissions",
      "@/lib/link-permissions/*",
      "@/lib/groups",
      "@/lib/groups/*",
      "@/lib/file-request",
      "@/lib/file-request/*",
      "@/lib/organization",
      "@/lib/organization/*",
      "@/lib/billing",
      "@/lib/billing/*",
      "@/lib/auth",
      "@/lib/auth/*",
      "@/lib/analytics",
      "@/lib/analytics/*",
      "@/lib/viewer",
      "@/lib/viewer/*",
      "@/lib/view",
      "@/lib/view/*",
      "@/lib/viewer-session",
      "@/lib/viewer-session/*",
      "@/lib/downloads",
      "@/lib/downloads/*",
      "@/lib/utils/analytics",
      "@/lib/utils/analytics/*",
      "@/lib/utils/auth",
      "@/lib/utils/auth/*",
      "@/lib/utils/dataroom",
      "@/lib/utils/dataroom/*",
      "@/lib/utils/links",
      "@/lib/utils/links/*",
      "@/lib/utils/viewer",
      "@/lib/utils/viewer/*",
      "@/lib/utils/org",
      "@/lib/utils/org/*",
    ],
    message: "This lib/ domain moved to @/features/<domain>/server.",
  },
  {
    group: [
      "@/components/document",
      "@/components/document/*",
      "@/components/folder",
      "@/components/folder/*",
      "@/components/links",
      "@/components/links/*",
      "@/components/dataroom",
      "@/components/dataroom/*",
      "@/components/agreements",
      "@/components/agreements/*",
      "@/components/analytics",
      "@/components/analytics/*",
      "@/components/auth",
      "@/components/auth/*",
      "@/components/billing",
      "@/components/billing/*",
      "@/components/link-invitations",
      "@/components/link-invitations/*",
      "@/components/content-move",
      "@/components/content-move/*",
      "@/components/section",
      "@/components/section/*",
      "@/components/downloads",
      "@/components/downloads/*",
      "@/components/visits",
      "@/components/visits/*",
      "@/components/upload",
      "@/components/upload/*",
      "@/components/collect",
      "@/components/collect/*",
      "@/components/exports",
      "@/components/exports/*",
      "@/components/workbench",
      "@/components/workbench/*",
      "@/components/storage-import",
      "@/components/storage-import/*",
      "@/components/modals",
      "@/components/modals/*",
      "@/components/welcome",
      "@/components/welcome/*",
      "@/components/icons",
      "@/components/icons/*",
    ],
    message: "These components moved to @/features/<domain>/components.",
  },
  {
    group: [
      "@/hooks/analytics",
      "@/hooks/analytics/*",
      "@/hooks/auth",
      "@/hooks/auth/*",
      "@/hooks/billing",
      "@/hooks/billing/*",
      "@/hooks/content",
      "@/hooks/content/*",
      "@/hooks/dataroom",
      "@/hooks/dataroom/*",
      "@/hooks/downloads",
      "@/hooks/downloads/*",
      "@/hooks/invitations",
      "@/hooks/invitations/*",
      "@/hooks/organization",
      "@/hooks/organization/*",
      "@/hooks/viewer",
      "@/hooks/viewer/*",
      "@/hooks/visits",
      "@/hooks/visits/*",
      "@/hooks/filters",
      "@/hooks/filters/*",
      "@/hooks/query/analytics",
      "@/hooks/query/analytics/*",
      "@/hooks/workbench",
      "@/hooks/workbench/*",
      "@/hooks/pdf",
      "@/hooks/pdf/*",
    ],
    message: "These hooks moved to @/features/<domain>/hooks.",
  },
];

// Exact-specifier bans: pattern groups use gitignore semantics, so a bare
// entry would also ban every subpath (wrong for the barrel case).
const deadModulePaths = [
  {
    name: "@/hooks",
    message:
      'The "@/hooks" barrel was removed. Import from the specific module, e.g. "@/hooks/query/useLocalStorage".',
  },
];

// UI barrels force client+whole bundle; use deep subpaths.
const uiBarrelPaths = [
  {
    name: "@hvelv/ui",
    message:
      'Do not import from "@hvelv/ui" barrel. Use deep subpath, e.g. "@hvelv/ui/components/button" or "@hvelv/ui/hooks/useIsMobile".',
  },
  {
    name: "@hvelv/ui/components",
    message:
      'Do not import from "@hvelv/ui/components" barrel. Use deep subpath, e.g. "@hvelv/ui/components/button".',
  },
  {
    name: "@hvelv/ui/hooks",
    message:
      'Do not import from "@hvelv/ui/hooks" barrel. Use deep subpath, e.g. "@hvelv/ui/hooks/useKeyboardShortcut".',
  },
];

/** Shared by the legacy components/hooks boundary and the src/features one. */
const clientDbPaths = [
  {
    name: "@hvelv/db",
    message:
      "Client code must not import @hvelv/db (pulls pg). Use @hvelv/db/models or @hvelv/db/enums for types.",
  },
  {
    name: "@hvelv/db/schema",
    message:
      "Client code must not import @hvelv/db/schema. Use @hvelv/db/models or @hvelv/db/enums for types.",
  },
];

const proxyPaths = [
  {
    name: "server-only",
    message: "proxy must stay Edge - no server-only",
  },
  { name: "@hvelv/db", message: "proxy must stay Edge - no DB" },
  {
    name: "@hvelv/db/schema",
    message: "proxy must stay Edge - no DB schema",
  },
  {
    name: "@hvelv/env",
    message: "proxy must stay Edge - use @/lib/env/helpers",
  },
  {
    name: "@/lib/env",
    message: "proxy must stay Edge - use @/lib/env/helpers",
  },
  { name: "@/lib/redis", message: "proxy must stay Edge - no Redis" },
  {
    name: "@/lib/proxy/inviteRedirect",
    message: "proxy must stay Edge - no invite DB",
  },
];

/** @typedef {{ name: string, message: string }} ImportPath */
/** @typedef {{ group: string[], message: string, allowTypeImports?: boolean | undefined }} ImportPattern */
/** @param {ImportPath[]} [additionalPaths] @param {ImportPattern[]} [additionalPatterns]
 * @returns {["error", { paths: ImportPath[], patterns: ImportPattern[] }]} */
const restrictedImports = (additionalPaths = [], additionalPatterns = []) => [
  "error",
  {
    paths: [...deadModulePaths, ...uiBarrelPaths, ...additionalPaths],
    patterns: [...deadModulePatterns, ...additionalPatterns],
  },
];

export default [
  {
    ignores: [
      "src/app/compare-preview/**",
      ".trigger/**",
      ".next/**",
      "scripts/**",
      "*.config.*",
      "*.mjs",
      "public/pdfjs/**",
      "public/sheets-wasm/**",
      "locales/generated/**",
    ],
  },
  ...nextJsConfig,
  {
    files: ["src/app/api/v1/openapi.json/route.ts"],
    rules: { "turbo/no-undeclared-env-vars": "off" },
  },
  {
    ...lingui.configs["flat/recommended"],
    files: ["src/**/*.{ts,tsx}"],
  },
  // Hardcoded-string guard scoped to UI layers only. Server/API layers
  // return plain-string errors as an API contract; user-facing handler
  // copy goes through msgTr.
  ...linguiNoUnlocalizedStringsConfig({
    files: [
      "src/app/**/*.{ts,tsx}",
      "src/components/**/*.{ts,tsx}",
      "src/hooks/**/*.{ts,tsx}",
      // Email templates only; sender/subject infra stays plain-string.
      "src/lib/emails/**/*.tsx",
      "src/features/**/components/**/*.{ts,tsx}",
      "src/features/**/hooks/**/*.{ts,tsx}",
      "src/features/**/shared/**/*.{ts,tsx}",
    ],
    ignores: [
      "src/app/api/**",
      // Server layers (incl. server/**/shared emitters) are API contracts.
      "src/features/**/server/**",
      // Intentional English fallback when no I18nProvider is mounted.
      "src/app/global-error.tsx",
      "src/components/globalErrorBoundaryLabels.ts",
      "src/components/common/RouteError.tsx",
      // Globe marker data: proper-noun city names + coordinates.
      "src/components/common/CobeGlobe/**/*.data.ts",
      // Legal footer address data.
      "src/lib/emails/emailConstants.ts",
      // Brand proper nouns (authenticator product names by AAGUID).
      "src/features/auth/shared/passkeys/passkeyAuthenticatorName.ts",
    ],
  }),
  {
    files: ["**/*.{ts,tsx}"],
    ignores: [
      "src/components/**/*.{ts,tsx}",
      "src/hooks/**/*.{ts,tsx}",
      "src/features/**/*.{ts,tsx}",
      "src/lib/**/*.{ts,tsx}",
      "proxy.ts",
    ],
    rules: {
      "no-restricted-imports": restrictedImports(),
    },
  },
  {
    files: [
      "src/components/**/*.{ts,tsx}",
      "src/hooks/**/*.{ts,tsx}",
      "src/features/**/*.{ts,tsx}",
    ],
    ignores: ["src/**/server/**", "src/features/**/api-v1/**"],
    rules: {
      "no-restricted-imports": restrictedImports(clientDbPaths),
    },
  },
  {
    files: ["src/**/server/**/*.{ts,tsx}"],
    ignores: ["src/features/**/api-v1/**"],
    rules: {
      "no-restricted-imports": restrictedImports(),
    },
  },
  {
    files: ["proxy.ts"],
    rules: {
      "no-restricted-imports": restrictedImports(proxyPaths),
    },
  },
  {
    files: ["**/*.{ts,tsx}"],
    plugins: { hvelv: boundaryRules },
    rules: {
      "hvelv/no-server-imports-in-client": "error",
      "hvelv/no-cross-feature-deep-imports": "error",
    },
  },
  {
    files: ["src/features/**/api-v1/**"],
    rules: {
      "no-restricted-imports": restrictedImports(
        [],
        [
          {
            group: [
              "@/features/content/server/queries/*",
              "@/features/*/server/queries/*",
            ],
            allowTypeImports: true,
            message:
              "v1 adapters must go through the domain service (e.g. links.service) - raw queries bypass narrowing enforcement.",
          },
          {
            group: ["@hvelv/db"],
            allowTypeImports: true,
            message:
              "v1 adapters must go through the domain service - direct DB access bypasses narrowing enforcement.",
          },
        ],
      ),
    },
  },
  {
    // Route files are transport only. DB access belongs in a feature service or
    // a lib/api/handlers adapter; the route just frames the HTTP response.
    files: ["src/app/api/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": restrictedImports(
        [],
        [
          {
            group: ["@hvelv/db", "@hvelv/db/schema"],
            allowTypeImports: true,
            message:
              "Route files must not touch the database. Move the logic to a feature service or lib/api/handlers adapter.",
          },
        ],
      ),
    },
  },
  ...tanstackQuery.configs["flat/recommended"],
];
