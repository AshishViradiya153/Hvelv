import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const WEB_ROOT = fileURLToPath(new URL("../", import.meta.url));

/** @param {string} path */
const toPosix = (path) => path.split(sep).join("/");
/** @param {string} filename */
const relFile = (filename) => toPosix(relative(WEB_ROOT, filename));

/** Roots that pull Node-only code into a browser bundle. Subpaths are opt-in. */
const SERVER_ROOTS = [
  "@hvelv/db",
  "@hvelv/db/schema",
  "@hvelv/stripe",
  "@hvelv/object-storage",
  "@hvelv/env",
];
const CLIENT_SUBPATHS =
  /^@hvelv\/(db\/(models|enums)|stripe\/catalog|object-storage\/shared)$/;

const DEEP_FEATURE_IMPORT =
  /^@\/features\/([^/]+)\/(client|components|hooks|lib|server|shared|schemas)\//;
const OWN_FEATURE = /^src\/features\/([^/]+)\//;

/** @param {import("eslint").SourceCode} sourceCode */
function hasUseClientDirective(sourceCode) {
  const first = sourceCode.ast.body[0];
  return (
    first?.type === "ExpressionStatement" &&
    "directive" in first &&
    first.directive === "use client"
  );
}

/** Hooks are client modules even without the directive; a missing directive must not hide a server import.
 * @param {string} filename */
function isClientPath(filename) {
  const rel = relFile(filename);
  if (rel.startsWith("..")) return false;
  if (rel.includes("/api-v1/")) return false;
  if (rel.startsWith("src/features/") && rel.includes("/server/")) return false;
  if (/(^|\/)hooks\//.test(rel)) return true;
  const base = rel.split("/").pop() ?? "";
  return /^use[A-Z0-9].*\.(ts|tsx)$/.test(base);
}

/** @param {import("eslint").SourceCode} sourceCode @param {string} filename */
function isClientFile(sourceCode, filename) {
  return hasUseClientDirective(sourceCode) || isClientPath(filename);
}

const serverOnlyCache = new Map();

/** @param {string} filename */
function hasServerOnlyMarker(filename) {
  const cached = serverOnlyCache.get(filename);
  if (cached !== undefined) return cached;
  let marked = false;
  try {
    const head = readFileSync(filename, "utf8").slice(0, 2000);
    marked = /(?:^|\n)\s*(?:import|export)\s+["']server-only["']/.test(head);
  } catch {
    // Unreadable file counts as unmarked.
  }
  serverOnlyCache.set(filename, marked);
  return marked;
}

/** Resolve `@/` and relative specifiers to a file on disk.
 * @param {string} spec @param {string} fromFile */
function resolveLocalSpecifier(spec, fromFile) {
  let base;
  if (spec.startsWith("@/")) base = join(WEB_ROOT, spec.slice(2));
  else if (spec.startsWith(".")) base = resolve(dirname(fromFile), spec);
  else return null;
  for (const candidate of [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    join(base, "index.ts"),
    join(base, "index.tsx"),
  ]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

/** @param {any} node */
function isTypeOnly(node) {
  if (node.importKind === "type" || node.exportKind === "type") return true;
  const specifiers = node.specifiers;
  if (!specifiers?.length) return false;
  for (const specifier of specifiers) {
    if (specifier.importKind !== "type" && specifier.exportKind !== "type") {
      return false;
    }
  }
  return true;
}

/** @type {import("eslint").ESLint.Plugin} */
export default {
  meta: { name: "hvelv-boundaries" },
  rules: {
    "no-server-imports-in-client": {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          forbidden:
            '"{{spec}}" is server-only and cannot be imported from a client module. Import a client-safe subpath (e.g. @hvelv/stripe/catalog, @hvelv/db/enums) or move the shared value out of the server module.',
        },
      },
      /** @param {import("eslint").Rule.RuleContext} context */
      create(context) {
        if (!isClientFile(context.sourceCode, context.filename)) return {};
        /** @type {(node: any) => void} */
        const check = (node) => {
          const spec = node.source?.value;
          if (typeof spec !== "string" || CLIENT_SUBPATHS.test(spec)) return;
          if (isTypeOnly(node)) return;
          const target = resolveLocalSpecifier(spec, context.filename);
          if (
            SERVER_ROOTS.includes(spec) ||
            /^@\/features\/[^/]+\/server(?:\/|$)/.test(spec) ||
            (target !== null && hasServerOnlyMarker(target))
          ) {
            context.report({ node, messageId: "forbidden", data: { spec } });
          }
        };
        return {
          ImportDeclaration: check,
          ExportNamedDeclaration: check,
          ExportAllDeclaration: check,
          ImportExpression: check,
        };
      },
    },
    "no-cross-feature-deep-imports": {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          forbidden:
            '"{{spec}}" reaches into another feature\'s internals. Import from the @/features/{{target}} barrel; add the export there if missing.',
        },
      },
      /** @param {import("eslint").Rule.RuleContext} context */
      create(context) {
        const filename = context.filename;
        // Only feature modules are governed: app composition files and the
        // legacy lib/components/hooks layers import feature internals
        // directly and must stay out of feature-to-feature barrel cycles.
        const own = relFile(filename).match(OWN_FEATURE)?.[1];
        if (!own) return {};
        return {
          /** @param {any} node */
          "ImportDeclaration, ExportNamedDeclaration, ExportAllDeclaration, ImportExpression"(
            node,
          ) {
            const spec = node.source?.value;
            if (typeof spec !== "string") return;
            const match = spec.match(DEEP_FEATURE_IMPORT);
            if (!match || match[1] === own) return;
            context.report({
              node,
              messageId: "forbidden",
              data: { spec, target: match[1] },
            });
          },
        };
      },
    },
  },
};
