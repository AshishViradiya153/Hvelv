import {
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative } from "node:path";
import { defineConfig, type Options } from "tsup";

const SRC = "src";
const DIST = "dist";
const USE_CLIENT = '"use client";\n';

/** Pure utilities safe to import from Server Components (no React client APIs). */
const LIB_SERVER_SAFE = new Set([
  "lib/csvSort.js",
  "lib/dataTable.js",
  "lib/dropHighlight.js",
  "lib/glideGridTheme.js",
  "lib/parseDelimitedText.js",
  "lib/parsers.js",
  "lib/pdfjsAssets.js",
  "lib/promptComposerUrls.js",
  "lib/responseBytes.js",
  "lib/richText/normalize.js",
  "lib/richText/parseBody.js",
  "lib/stripUndefined.js",
  "lib/tableFeatures.js",
  "lib/tagColor.js",
  "lib/utils.js",
  "lib/viewerSize.js",
]);

/** Static components safe for Server Components (no state, effects, Radix, animation libraries, or events). */
const COMPONENTS_SERVER_SAFE = new Set([
  "components/bannerDotsFallback.js",
  "components/badge.js",
  "components/badgeVariants.js",
  "components/card.js",
  "components/empty.js",
  "components/icons/AccountIcon.js",
  "components/icons/AppleIcon.js",
  "components/icons/ContentFilterIcon.js",
  "components/icons/CustomFieldResponseIcon.js",
  "components/icons/DataroomFolderIcon.js",
  "components/icons/EditIcon.js",
  "components/icons/ExperienceIcon.js",
  "components/icons/GoogleIcon.js",
  "components/icons/LinkedInIcon.js",
  "components/icons/LockerIcon.js",
  "components/icons/NotionIcon.js",
  "components/icons/OrganizationIcon.js",
  "components/icons/PanelLeftClose.js",
  "components/icons/PanelLeftOpen.js",
  "components/icons/PdfIcon.js",
  "components/icons/UserIcon.js",
  "components/icons/XLogoIcon.js",
  "components/icons/fileCategoryIconMap.js",
  "components/icons/fileCategoryIcons.js",
  "components/icons/index.js",
  "components/icons/phosphor.js",
  "components/icons/texture.js",
  "components/kbd.js",
  "components/logo.js",
  "components/skeleton.js",
  "components/tagColorDot.js",
  "components/timestampFormatters.js",
]);

function needsUseClient(relPath: string): boolean {
  if (LIB_SERVER_SAFE.has(relPath)) return false;
  if (COMPONENTS_SERVER_SAFE.has(relPath)) return false;
  if (relPath.startsWith("types/") || relPath.startsWith("config/"))
    return false;
  if (relPath === "index.js") return true;
  if (
    relPath.startsWith("components/") ||
    relPath.startsWith("hooks/") ||
    relPath.startsWith("context/")
  ) {
    return true;
  }
  if (relPath.startsWith("lib/")) {
    return relPath.endsWith(".js") && !LIB_SERVER_SAFE.has(relPath);
  }
  return false;
}

function walkDistJs(dir: string, files: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const fullPath = join(dir, name);
    if (statSync(fullPath).isDirectory()) {
      walkDistJs(fullPath, files);
      continue;
    }
    if (!name.endsWith(".js") || name.endsWith(".css.js")) continue;
    files.push(relative(DIST, fullPath));
  }
  return files;
}

function stampUseClientBoundaries(): void {
  for (const relPath of walkDistJs(DIST)) {
    if (!needsUseClient(relPath)) continue;

    const fullPath = join(DIST, relPath);
    const content = readFileSync(fullPath, "utf8");
    if (content.startsWith(USE_CLIENT)) continue;

    writeFileSync(fullPath, USE_CLIENT + content);
  }
}

function collectSourceEntries(
  dir: string,
  entries: Record<string, string> = {},
): Record<string, string> {
  for (const name of readdirSync(dir)) {
    const fullPath = join(dir, name);
    if (!statSync(fullPath).isDirectory()) {
      if (!/\.(ts|tsx)$/.test(name)) continue;

      const key = relative(SRC, fullPath).replace(/\.(ts|tsx)$/, "");
      entries[key] = fullPath;
      continue;
    }

    collectSourceEntries(fullPath, entries);
  }

  return entries;
}

function getTsupEntries(): Record<string, string> {
  return collectSourceEntries(SRC);
}

function copyCssAssets(): void {
  function walk(dir: string): void {
    for (const name of readdirSync(dir)) {
      const fullPath = join(dir, name);
      if (statSync(fullPath).isDirectory()) {
        walk(fullPath);
        continue;
      }
      if (!name.endsWith(".css")) continue;

      const relPath = relative(SRC, fullPath);
      const destPath = join(DIST, relPath);
      mkdirSync(dirname(destPath), { recursive: true });
      copyFileSync(fullPath, destPath);
    }
  }

  walk(SRC);
}

const external = [
  "react",
  "react-dom",
  "react/jsx-runtime",
  "next",
  "next-themes",
  "next/link",
  "next/image",
  "next/navigation",
  "radix-ui",
  "class-variance-authority",
  "cn",
  "tw-animate-css",
  "zod",
  /^@hvelv\/ui(\/.*)?$/,
];

export default defineConfig((options: Options) => ({
  entry: getTsupEntries(),
  format: ["esm"],
  target: "es2023",
  platform: "browser",
  silent: !options.watch,
  bundle: false,
  dts: false,
  sourcemap: true,
  clean: false,
  splitting: false,
  treeshake: false,
  external,
  async onSuccess() {
    copyCssAssets();
    stampUseClientBoundaries();
  },
  ...options,
}));
