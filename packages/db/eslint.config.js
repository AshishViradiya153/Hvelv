import { config as baseConfig } from "@hvelv/eslint-config/base";

/** @type {import("eslint").Linter.Config[]} */
export default [
  ...baseConfig,
  {
    ignores: [
      "**/dist/**",
      "**/drizzle/migrations/**",
      "scripts/**",
      "drizzle.config.ts",
    ],
  },
];
