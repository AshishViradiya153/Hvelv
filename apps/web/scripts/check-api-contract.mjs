// Asserts OpenAPI, Next routes, endpoint permissions and the private namespace
// describe one contract. Public handlers live only in /api/v1.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const repoRoot = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
);
const webSrc = join(repoRoot, "apps", "web", "src");
const apiRoot = join(webSrc, "app", "api", "v1");
const internalApiRoot = join(webSrc, "app", "api", "internal");
const permissionsFile = join(
  webSrc,
  "features",
  "auth",
  "server",
  "api-key",
  "permissions",
  "endpointRoles.ts",
);
const spec = JSON.parse(
  readFileSync(join(repoRoot, "packages", "sdk", "openapi.json"), "utf8"),
);
const METHODS = ["get", "post", "patch", "delete", "put"];
const META_ROUTES = new Set(["GET /docs", "GET /openapi.json"]);
const failures = [];

/** @param {string} file */
function parseSource(file) {
  return ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
}

/** @param {ts.Node} node @param {(node: ts.Node) => void} visit */
function walk(node, visit) {
  visit(node);
  ts.forEachChild(node, (child) => walk(child, visit));
}

/** @param {string} dir @param {string[]} [files] @returns {string[]} */
function walkFiles(dir, files = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules") continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walkFiles(full, files);
    else if (/\.(ts|tsx)$/.test(name)) files.push(full);
  }
  return files;
}

/** @param {string} dir @param {string[]} [files] @returns {string[]} */
function walkRoutes(dir, files = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walkRoutes(full, files);
    else if (name === "route.ts") files.push(full);
  }
  return files;
}

/** @param {string} path */
function routeFileFor(path) {
  return join(
    apiRoot,
    ...path
      .replace(/^\//, "")
      .replace(/\{([^}]+)\}/g, "[$1]")
      .split("/"),
    "route.ts",
  );
}

/** @param {ts.SourceFile} source */
function declaredMethods(source) {
  const methods = new Set();
  for (const stmt of source.statements) {
    if (
      !ts.canHaveModifiers(stmt) ||
      !ts
        .getModifiers(stmt)
        ?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
    ) {
      continue;
    }
    if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        if (
          ts.isIdentifier(decl.name) &&
          METHODS.includes(decl.name.text.toLowerCase())
        ) {
          methods.add(decl.name.text.toLowerCase());
        }
      }
    } else if (
      (ts.isFunctionDeclaration(stmt) || ts.isClassDeclaration(stmt)) &&
      stmt.name &&
      METHODS.includes(stmt.name.text.toLowerCase())
    ) {
      methods.add(stmt.name.text.toLowerCase());
    }
  }
  return methods;
}

/** @param {ts.SourceFile} source @returns {{ method: string, url: string }[]} */
function declaredEndpoints(source) {
  /** @type {{ method: string, url: string }[]} */
  const endpoints = [];
  walk(source, (node) => {
    if (
      !ts.isPropertyAssignment(node) ||
      !ts.isIdentifier(node.name) ||
      node.name.text !== "endpoint" ||
      !ts.isStringLiteral(node.initializer)
    ) {
      return;
    }
    const match = /^([A-Z]+) \/v1(\/.*)$/.exec(node.initializer.text);
    if (match) {
      endpoints.push({
        method: (match[1] ?? "").toLowerCase(),
        url: (match[2] ?? "").replace(/:([A-Za-z0-9_]+)/g, "{$1}"),
      });
    }
  });
  return endpoints;
}

/** @param {string} dir @returns {string} */
function routePathOf(dir) {
  return (
    "/" +
    dir
      .split("/")
      .map((segment) =>
        segment.startsWith("[") && segment.endsWith("]")
          ? `{${segment.slice(1, -1)}}`
          : segment,
      )
      .join("/")
  );
}

/** @param {ts.Expression | undefined} expr */
function unwrap(expr) {
  while (
    expr &&
    (ts.isSatisfiesExpression(expr) ||
      ts.isAsExpression(expr) ||
      ts.isParenthesizedExpression(expr))
  ) {
    expr = expr.expression;
  }
  return expr;
}

/** @param {ts.SourceFile} source */
function internalMirrorViolations(source) {
  /** @type {string[]} */
  const issues = [];
  walk(source, (node) => {
    if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      issues.push(
        "re-exports a handler; public handlers must live in one file",
      );
    } else if (
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier) &&
      /(^|\/)v1\/|\/app\/api\/v1/.test(node.moduleSpecifier.text)
    ) {
      issues.push("imports a public v1 route");
    }
  });
  return issues;
}

/** @param {ts.SourceFile} source @returns {number[]} */
function rawGatewayFetchLines(source) {
  const lines = new Set();
  walk(source, (node) => {
    if (
      !ts.isCallExpression(node) ||
      !ts.isIdentifier(node.expression) ||
      node.expression.text !== "fetch"
    ) {
      return;
    }
    for (const arg of node.arguments) {
      let found = false;
      walk(arg, (inner) => {
        if (
          (ts.isStringLiteralLike(inner) ||
            ts.isTemplateHead(inner) ||
            ts.isTemplateMiddle(inner) ||
            ts.isTemplateTail(inner)) &&
          /\/api\/(v1|internal)(\/|$)/.test(inner.text)
        ) {
          found = true;
        }
      });
      if (found) {
        lines.add(
          source.getLineAndCharacterOfPosition(node.getStart()).line + 1,
        );
        break;
      }
    }
  });
  return [...lines];
}

const roleKeys = new Set();
walk(parseSource(permissionsFile), (node) => {
  if (
    !ts.isVariableDeclaration(node) ||
    !ts.isIdentifier(node.name) ||
    node.name.text !== "ENDPOINT_ROLES" ||
    !node.initializer
  ) {
    return;
  }
  const init = unwrap(node.initializer);
  if (!init || !ts.isObjectLiteralExpression(init)) return;
  for (const prop of init.properties) {
    if (ts.isPropertyAssignment(prop) && ts.isStringLiteral(prop.name)) {
      roleKeys.add(
        prop.name.text
          .replace(/^([A-Z]+) \/v1/, "$1 ")
          .replace(/:([A-Za-z0-9_]+)/g, "{$1}"),
      );
    }
  }
});
if (roleKeys.size === 0) {
  console.error("Could not extract any ENDPOINT_ROLES keys.");
  process.exit(1);
}

// Private routes have no v1 counterpart but still assert endpoint permissions.
const internalEndpoints = new Set();
for (const file of walkRoutes(internalApiRoot)) {
  const source = parseSource(file);
  const rel = relative(repoRoot, file);
  for (const issue of new Set(internalMirrorViolations(source))) {
    failures.push(`${rel}: ${issue}`);
  }
  const endpoints = declaredEndpoints(source);
  const path = routePathOf(relative(internalApiRoot, dirname(file)));
  for (const method of declaredMethods(source)) {
    if (!endpoints.some((endpoint) => endpoint.method === method)) {
      failures.push(
        `${method.toUpperCase()} ${path}: ${rel} has no endpoint permission key`,
      );
    }
  }
  for (const { method, url } of endpoints) {
    const endpoint = `${method.toUpperCase()} ${url}`;
    internalEndpoints.add(endpoint);
    if (spec.paths[url]?.[method]) {
      failures.push(
        `${endpoint}: dashboard-private route in ${rel} collides with openapi.json`,
      );
    }
    if (url !== path) {
      failures.push(
        `${endpoint}: endpoint permission path in ${rel} does not match ${path}`,
      );
    }
  }
}

const specEndpoints = new Set();
const bearerEndpoints = new Set();
for (const [path, pathItem] of Object.entries(spec.paths)) {
  for (const method of METHODS) {
    const operation = pathItem[method];
    if (!operation) continue;
    const endpoint = `${method.toUpperCase()} ${path}`;
    specEndpoints.add(endpoint);
    const bearer = operation.security?.some(
      (/** @type {Record<string, unknown>} */ scheme) => "bearerAuth" in scheme,
    );
    if (bearer) bearerEndpoints.add(endpoint);
    else if (!("x-auth" in operation) && !("x-public" in operation)) {
      failures.push(`${endpoint}: missing auth metadata`);
    }
    const file = routeFileFor(path);
    let source;
    try {
      source = parseSource(file);
    } catch {
      failures.push(`${endpoint}: missing ${relative(repoRoot, file)}`);
      continue;
    }
    if (!declaredMethods(source).has(method)) {
      failures.push(
        `${endpoint}: ${relative(repoRoot, file)} does not export ${method.toUpperCase()}`,
      );
    }
  }
}

for (const file of walkRoutes(apiRoot)) {
  const path = routePathOf(relative(apiRoot, dirname(file)));
  const rel = relative(repoRoot, file);
  const source = parseSource(file);
  const methods = declaredMethods(source);
  const endpoints = declaredEndpoints(source);

  for (const { method, url } of endpoints) {
    const endpoint = `${method.toUpperCase()} ${url}`;
    if (!specEndpoints.has(endpoint)) {
      failures.push(
        `${endpoint}: endpoint permission key in ${rel} is not in openapi.json`,
      );
    }
    if (url !== path) {
      failures.push(
        `${endpoint}: endpoint permission path in ${rel} does not match ${path}`,
      );
    }
  }
  for (const method of methods) {
    const endpoint = `${method.toUpperCase()} ${path}`;
    if (
      !endpoints.some((e) => e.method === method) &&
      !META_ROUTES.has(endpoint) &&
      bearerEndpoints.has(endpoint)
    ) {
      failures.push(`${endpoint}: ${rel} has no endpoint permission key`);
    }
    if (!specEndpoints.has(endpoint) && !META_ROUTES.has(endpoint)) {
      failures.push(`${endpoint}: ${rel} is not in openapi.json`);
    }
  }
}

for (const key of roleKeys) {
  if (!specEndpoints.has(key) && !internalEndpoints.has(key)) {
    failures.push(`${key}: stale ENDPOINT_ROLES entry`);
  }
}
for (const key of internalEndpoints) {
  if (!roleKeys.has(key)) {
    failures.push(`${key}: internal endpoint key not in ENDPOINT_ROLES`);
  }
}

// Raw fetch() bypasses orgFetch's session transport declaration and gets 401.
for (const file of walkFiles(webSrc)) {
  const rel = relative(repoRoot, file);
  for (const line of rawGatewayFetchLines(parseSource(file))) {
    failures.push(
      `${rel}:${line}: raw fetch() to gateway URL; use orgFetch/fetcher`,
    );
  }
}

if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log(
  `API contract verified: ${specEndpoints.size} public endpoints, ${internalEndpoints.size} dashboard-private endpoints.`,
);
