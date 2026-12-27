// Generates the OpenAPI-derived TypeScript surface for @hvelv/sdk.
// Run `pnpm --filter @hvelv/sdk generate` after changing openapi.json.

import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import openapiTS, { astToString } from "openapi-typescript";

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const specPath = join(packageRoot, "openapi.json");
const generatedDir = join(packageRoot, "src", "generated");
const resourcesDir = join(generatedDir, "resources");
const packageJson = JSON.parse(
  await readFile(join(packageRoot, "package.json"), "utf8"),
);
const spec = JSON.parse(await readFile(specPath, "utf8"));

const METHODS = ["get", "post", "patch", "delete", "put"];
const ALL_HTTP_METHODS = new Set([...METHODS, "head", "options", "trace"]);
const RESERVED_PARAM_NAMES = new Set([
  "arguments",
  "await",
  "break",
  "case",
  "catch",
  "class",
  "const",
  "continue",
  "debugger",
  "default",
  "delete",
  "do",
  "else",
  "enum",
  "eval",
  "export",
  "extends",
  "false",
  "finally",
  "for",
  "function",
  "if",
  "implements",
  "import",
  "in",
  "instanceof",
  "interface",
  "let",
  "new",
  "null",
  "package",
  "private",
  "protected",
  "public",
  "return",
  "static",
  "super",
  "switch",
  "this",
  "throw",
  "true",
  "try",
  "typeof",
  "var",
  "void",
  "while",
  "with",
  "yield",
]);

function assertIdentifier(name, what) {
  if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name)) {
    throw new Error(
      `generate: invalid ${what} identifier ${JSON.stringify(name)}`,
    );
  }
}

function assertParamName(name) {
  assertIdentifier(name, "path parameter");
  if (RESERVED_PARAM_NAMES.has(name)) {
    throw new Error(
      `generate: reserved path parameter name ${JSON.stringify(name)}`,
    );
  }
}

/** Tag -> public namespace. Roots are stripped from operation ids. */
const TAG_CONFIG = {
  "API Keys": { property: "apiKeys", roots: ["apiKeys", "apiKey"] },
  Agreements: { property: "agreements", roots: ["agreements", "agreement"] },
  Analytics: { property: "analytics", roots: [] },
  Batch: { property: "batch", roots: [] },
  "Brand Kits": { property: "brandKits", roots: ["brandKits", "brandKit"] },
  Datarooms: { property: "datarooms", roots: ["datarooms", "dataroom"] },
  Documents: { property: "documents", roots: ["documents", "document"] },
  Contacts: { property: "contacts", roots: ["contacts", "contact"] },
  Content: { property: "content", roots: ["content"] },
  Nodes: { property: "nodes", roots: ["nodes", "node"] },
  Storage: { property: "storage", roots: ["storage"] },
  Watermarks: { property: "watermarks", roots: ["watermarks", "watermark"] },
  Workbench: { property: "workbench", roots: ["workbench"] },
  Domains: { property: "domains", roots: ["domains", "domain"] },
  Downloads: { property: "downloads", roots: ["downloads", "download"] },
  Errors: { property: "errors", roots: ["errors", "error"] },
  Exports: { property: "exports", roots: ["exports", "export"] },
  Folders: { property: "folders", roots: ["folders", "folder"] },
  Groups: { property: "groups", roots: ["groups", "group"] },
  Invitations: {
    property: "invitations",
    roots: ["invitations", "invitation"],
  },
  "Link Presets": {
    property: "linkPresets",
    roots: ["linkPresets", "linkPreset"],
  },
  Links: { property: "links", roots: ["links", "link"] },
  Members: { property: "members", roots: ["members", "member"] },
  Notifications: {
    property: "notifications",
    roots: ["notifications", "notification"],
  },
  Organizations: {
    property: "organizations",
    roots: ["organizations", "organization"],
  },
  Other: { property: "general", roots: [] },
  Roles: { property: "roles", roots: ["roles", "role"] },
  Tags: { property: "tags", roots: ["tags", "tag"] },
  Viewers: { property: "viewers", roots: ["viewers", "viewer"] },
  Webhooks: { property: "webhooks", roots: ["webhooks", "webhook"] },
};

const RESERVED_METHODS = new Set([
  "client",
  "constructor",
  "hasOwnProperty",
  "listAll",
  "request",
  "requestBytes",
  "requestPage",
  "then",
  "toJSON",
  "toString",
  "valueOf",
]);

/** Nested cursor envelopes that still deserve typed auto-iteration. */
/** @type {Record<string, { items: string, cursorParams: string[], cursorFields?: string[] }>} */
const NESTED_ITERATORS = {
  listAgreementAcceptances: { items: "acceptances", cursorParams: ["cursor"] },
  listContactVisits: { items: "visits", cursorParams: ["cursor"] },
  listDataroomRecentVisits: { items: "visits", cursorParams: ["cursor"] },
  listDocumentAcceptances: { items: "acceptances", cursorParams: ["cursor"] },
  listLinkInvitations: { items: "recipients", cursorParams: ["after"] },
  listNotifications: {
    items: "rows",
    cursorParams: ["cursorCreatedAt", "cursorId", "cursorSig"],
    cursorFields: ["createdAt", "id", "sig"],
  },
  listViewerVisits: { items: "visits", cursorParams: ["cursor"] },
};

function camelCase(value) {
  const words = value
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .split(/\s+/);
  return words
    .map((word, index) => {
      const lower = word.toLowerCase();
      if (index === 0) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join("");
}

function compareText(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function classNameFor(property) {
  return `${property.charAt(0).toUpperCase()}${property.slice(1)}Resource`;
}

function pathParamNames(path) {
  return [...path.matchAll(/\{([^}]+)\}/g)].map((match) => {
    const name = match[1];
    assertParamName(name);
    return name;
  });
}

function isCursorPage(op) {
  const hasCursor = (op.parameters ?? []).some(
    (parameter) => parameter.in === "query" && parameter.name === "cursor",
  );
  const schema = op.responses?.["200"]?.content?.["application/json"]?.schema;
  const pagination = schema?.properties?.pagination;
  const required = new Set(pagination?.required ?? []);
  return Boolean(
    hasCursor &&
    schema &&
    schema.type === "object" &&
    schema.properties?.data?.type === "array" &&
    pagination?.properties?.hasMore &&
    required.has("nextCursor") &&
    required.has("hasMore"),
  );
}

function isResponseModeled(op) {
  if (isFileExport(op)) return true;
  const successes = Object.entries(op.responses ?? {}).filter(([status]) =>
    /^2/.test(status),
  );
  return (
    successes.length > 0 &&
    successes.every(([status, response]) => {
      if (status === "204" || status === "205") return true;
      if (response?.content?.["application/json"]?.schema) return true;
      const content = response?.content;
      return Boolean(
        content &&
        Object.keys(content).length > 0 &&
        !("application/json" in content),
      );
    })
  );
}

function hasFormatField(op) {
  const queryFormat = (op.parameters ?? []).some(
    (parameter) => parameter.in === "query" && parameter.name === "format",
  );
  if (queryFormat) return true;
  const body = op.requestBody?.content?.["application/json"]?.schema;
  return Boolean(body?.properties?.format);
}

function hasJsonSuccess(op) {
  return Object.entries(op.responses ?? {}).some(
    ([status, response]) =>
      /^2/.test(status) && response?.content?.["application/json"],
  );
}

function isFileExport(op) {
  if (!hasFormatField(op)) return false;
  const content = op.responses?.["200"]?.content ?? {};
  return (
    "text/csv" in content ||
    Object.keys(content).some((type) => type.includes("spreadsheetml"))
  );
}

function returnsBytes(op) {
  const successes = Object.entries(op.responses ?? {}).filter(([status]) =>
    /^2/.test(status),
  );
  const withContent = successes.filter(
    ([, response]) =>
      response?.content && Object.keys(response.content).length > 0,
  );
  if (withContent.length === 0) return false;
  return (
    withContent.every(
      ([, response]) => !("application/json" in response.content),
    ) &&
    successes.every(
      ([status, response]) =>
        status === "204" ||
        status === "205" ||
        (response?.content &&
          Object.keys(response.content).length > 0 &&
          !("application/json" in response.content)),
    )
  );
}

function findRoot(operationId, root) {
  const lower = operationId.toLowerCase();
  const rootLower = root.toLowerCase();
  let from = 0;
  for (;;) {
    const at = lower.indexOf(rootLower, from);
    if (at < 0) return -1;
    const after = operationId[at + root.length];
    const startsWord = at === 0 || /[A-Z]/.test(operationId[at] ?? "");
    const endsWord = after === undefined || /[A-Z0-9]/.test(after);
    if (startsWord && endsWord) return at;
    from = at + 1;
  }
}

function stripRoot(operationId, roots) {
  const sorted = [...roots].sort((left, right) => right.length - left.length);
  for (const root of sorted) {
    const at = findRoot(operationId, root);
    if (at < 0) continue;
    const next = operationId.slice(0, at) + operationId.slice(at + root.length);
    if (next.length > 0) return next;
  }
  return operationId;
}

function docComment(summary, description, footer) {
  const lines = [];
  if (summary) lines.push(summary);
  if (description) {
    if (lines.length > 0) lines.push("");
    lines.push(...description.split(/\r?\n/));
  }
  if (footer) {
    if (lines.length > 0) lines.push("");
    lines.push(footer);
  }
  if (lines.length === 0) return "";
  const body = lines
    .map((line) => (line ? ` * ${line.replaceAll("*/", "*\\/")}` : " *"))
    .join("\n");
  return `/**\n${body}\n */\n`;
}

const tagDescriptions = new Map(
  (spec.tags ?? []).map((tag) => [tag.name, tag.description ?? ""]),
);

const operations = [];
for (const [path, pathItem] of Object.entries(spec.paths)) {
  for (const key of Object.keys(pathItem)) {
    if (ALL_HTTP_METHODS.has(key) && !METHODS.includes(key)) {
      throw new Error(`generate: unsupported HTTP method ${key} on ${path}`);
    }
  }
  for (const method of METHODS) {
    const op = pathItem[method];
    if (!op) continue;
    // Dashboard-only operations require a browser session, not an API key.
    if (op["x-auth"] === "session") continue;
    const mediaTypes = Object.keys(op.requestBody?.content ?? {});
    const unsupported = mediaTypes.filter(
      (type) => type !== "application/json" && type !== "multipart/form-data",
    );
    if (unsupported.length > 0) {
      throw new Error(
        `generate: ${op.operationId} has an unsupported request body (${unsupported.join(", ")})`,
      );
    }
    const tag = op.tags?.[0] ?? "Other";
    const config = TAG_CONFIG[tag] ?? {
      property: camelCase(tag),
      roots: [],
    };
    const queryParameters = (op.parameters ?? []).filter(
      (parameter) => parameter.in === "query",
    );
    const requiresIfMatch = (op.parameters ?? []).some(
      (parameter) =>
        parameter.in === "header" &&
        parameter.name === "If-Match" &&
        parameter.required,
    );
    operations.push({
      path,
      method: method.toUpperCase(),
      op,
      operationId: op.operationId,
      tag,
      property: config.property,
      roots: config.roots,
      pathParams: pathParamNames(path),
      hasQuery: queryParameters.length > 0,
      queryRequired: queryParameters.some((parameter) => parameter.required),
      hasFieldsParam: queryParameters.some(
        (parameter) => parameter.name === "fields",
      ),
      hasBody: Boolean(op.requestBody?.content?.["application/json"]),
      bodyRequired: Boolean(op.requestBody?.required),
      formDataBody: mediaTypes.includes("multipart/form-data"),
      isList: isCursorPage(op),
      nestedIterator: isCursorPage(op)
        ? undefined
        : NESTED_ITERATORS[op.operationId],
      isFileExport: isFileExport(op),
      expectsJson: hasJsonSuccess(op),
      returnsBytes: returnsBytes(op),
      formatInBody: Boolean(
        op.requestBody?.content?.["application/json"]?.schema?.properties
          ?.format,
      ),
      responseModeled: isResponseModeled(op),
      requiresIfMatch,
    });
  }
}

const byResource = new Map();
for (const entry of operations) {
  const group = byResource.get(entry.property) ?? {
    property: entry.property,
    tag: entry.tag,
    entries: [],
  };
  group.entries.push(entry);
  byResource.set(entry.property, group);
}

for (const group of byResource.values()) {
  const preferred = new Map();
  for (const entry of group.entries) {
    let name = stripRoot(entry.operationId, entry.roots);
    if (RESERVED_METHODS.has(name)) name = entry.operationId;
    entry.preferredName = name;
    preferred.set(name, (preferred.get(name) ?? 0) + 1);
  }
  const used = new Set();
  for (const entry of [...group.entries].sort((left, right) =>
    compareText(left.operationId, right.operationId),
  )) {
    let name =
      (preferred.get(entry.preferredName) ?? 0) > 1
        ? entry.operationId
        : entry.preferredName;
    let suffix = 2;
    while (used.has(name)) name = `${entry.operationId}${suffix++}`;
    used.add(name);
    entry.methodName = name;
    assertIdentifier(name, "method");
    if (entry.isList || entry.nestedIterator) {
      const baseName =
        entry.methodName === "list"
          ? "iterate"
          : entry.methodName.startsWith("list")
            ? `iterate${entry.methodName.slice(4)}`
            : `${entry.methodName}All`;
      let iteratorName = baseName;
      let suffix = 2;
      while (used.has(iteratorName)) iteratorName = `${baseName}${suffix++}`;
      if (entry.isList) entry.listAllName = iteratorName;
      else entry.nestedIteratorName = iteratorName;
      used.add(iteratorName);
      assertIdentifier(iteratorName, "iterator");
    }
  }
  group.className = classNameFor(group.property);
  group.fileName = `${group.property}.ts`;
}

const schemaAst = await openapiTS(spec);
await mkdir(generatedDir, { recursive: true });
await writeFile(
  join(generatedDir, "schema.ts"),
  astToString(schemaAst),
  "utf8",
);

await writeFile(
  join(generatedDir, "version.ts"),
  `// @generated by packages/sdk/scripts/generate.mjs from package.json and openapi.json. Do not edit manually.\n\nexport const SDK_VERSION = ${JSON.stringify(packageJson.version)};\nexport const API_VERSION = ${JSON.stringify(spec.info.version)};\n`,
  "utf8",
);

const manifest = [...operations]
  .sort((left, right) => compareText(left.operationId, right.operationId))
  .map(
    (entry) => `  {
    operationId: ${JSON.stringify(entry.operationId)},
    method: ${JSON.stringify(entry.method)},
    path: ${JSON.stringify(entry.path)},
    resource: ${JSON.stringify(entry.property)},
    methodName: ${JSON.stringify(entry.methodName)},
    paginated: ${entry.isList || Boolean(entry.nestedIterator)},
    iterator: ${
      entry.listAllName
        ? JSON.stringify(entry.listAllName)
        : entry.nestedIteratorName
          ? JSON.stringify(entry.nestedIteratorName)
          : "null"
    },
    responseModeled: ${entry.responseModeled},
  },`,
  )
  .join("\n");
await writeFile(
  join(generatedDir, "manifest.ts"),
  `// @generated by packages/sdk/scripts/generate.mjs from openapi.json. Do not edit manually.\n\nexport const API_OPERATIONS = [\n${manifest}\n] as const;\n\nexport type ApiOperation = (typeof API_OPERATIONS)[number];\nexport type ApiOperationId = ApiOperation["operationId"];\n`,
  "utf8",
);

await rm(resourcesDir, { recursive: true, force: true });
await mkdir(resourcesDir, { recursive: true });

const sortedGroups = [...byResource.values()].sort((left, right) =>
  compareText(left.property, right.property),
);

for (const group of sortedGroups) {
  const usedTypes = new Set(["RequestExecutor", "RequestOptions"]);
  const methods = [];
  for (const entry of group.entries) {
    const id = entry.operationId;
    const pathArgs = entry.pathParams.map(
      (name) =>
        `${name}: OperationPathParams<${JSON.stringify(id)}>[${JSON.stringify(name)}]`,
    );
    if (entry.pathParams.length > 0) usedTypes.add("OperationPathParams");

    const bodyArg = entry.formDataBody
      ? "body: FormData"
      : entry.hasBody
        ? `body${entry.bodyRequired ? "" : "?"}: OperationBody<${JSON.stringify(id)}>`
        : "";
    if (entry.hasBody) usedTypes.add("OperationBody");
    const paramsArg = entry.hasQuery
      ? `params${entry.queryRequired ? "" : "?"}: OperationQuery<${JSON.stringify(id)}>`
      : "";
    const optionsArg = entry.requiresIfMatch
      ? "options: RequestOptions & { ifMatch: string }"
      : "options?: RequestOptions";
    const args = [...pathArgs, bodyArg, paramsArg, optionsArg].filter(Boolean);

    const requestFields = [
      `method: ${JSON.stringify(entry.method)}`,
      `path: ${JSON.stringify(entry.path)}`,
    ];
    if (entry.pathParams.length > 0) {
      requestFields.push(`pathParams: { ${entry.pathParams.join(", ")} }`);
    }
    if (entry.hasQuery) requestFields.push("query: params");
    if (entry.hasBody || entry.formDataBody) requestFields.push("body");
    if (entry.expectsJson && !entry.isFileExport) {
      requestFields.push('responseType: "json"');
    }
    requestFields.push("...options");

    const summary = entry.op.summary ?? "";
    const description = entry.op.description ?? "";
    const footer = `\`${entry.method} ${entry.path}\` · \`${id}\``;

    if (entry.isList) {
      usedTypes.add("OperationListItem");
      usedTypes.add("OperationPage");
      usedTypes.add("OperationPageHandle");
      if (entry.hasQuery) usedTypes.add("OperationListQuery");
      const listParamsArg = entry.hasQuery
        ? `params${entry.queryRequired ? "" : "?"}: OperationListQuery<${JSON.stringify(id)}>`
        : "";
      const listArgs = [...pathArgs, bodyArg, listParamsArg, optionsArg].filter(
        Boolean,
      );
      // The generated closure calls the same method with the next position.
      const callArgs = [...entry.pathParams];
      if (entry.hasBody || entry.formDataBody) callArgs.push("body");
      if (entry.hasQuery) callArgs.push("withPagePosition(params, position)");
      callArgs.push("options");
      methods.push(
        `${docComment(summary, description, footer)}  ${entry.methodName}(${listArgs.join(", ")}): ${`Promise<OperationPageHandle<${JSON.stringify(id)}>>`} {\n    return this.client.requestPage<OperationPage<${JSON.stringify(id)}>, OperationListItem<${JSON.stringify(id)}>>(\n      { ${requestFields.join(", ")} },\n      (position) => this.${entry.methodName}(${callArgs.join(", ")}),\n    );\n  }\n`,
      );
      if (entry.hasFieldsParam) {
        usedTypes.add("SparseResult");
        usedTypes.add("ProjectedItem");
        usedTypes.add("ProjectedPage");
        usedTypes.add("ProjectedPageHandle");
        const sparsePage = `ProjectedPageHandle<${JSON.stringify(id)}>`;
        methods.push(
          `${docComment("List with sparse fields", "`fields` projects each row; omitted keys are absent.", footer)}  ${entry.methodName}Projected(${pathArgs.join(", ")}${pathArgs.length > 0 ? ", " : ""}params: OperationQuery<${JSON.stringify(id)}> & { fields: string }, options?: RequestOptions): Promise<${sparsePage}> {\n    return this.client.requestPage<ProjectedPage<${JSON.stringify(id)}>, ProjectedItem<${JSON.stringify(id)}>>(\n      { ${requestFields.join(", ")} },\n      (position) => this.${entry.methodName}Projected(${entry.pathParams.join(", ")}${entry.pathParams.length > 0 ? ", " : ""}withPagePosition(params, position), options),\n    );\n  }\n\n${docComment("Iterate with sparse fields", "Follows the page direction with `fields` applied.", footer)}  async *${entry.listAllName}Projected(${pathArgs.join(", ")}${pathArgs.length > 0 ? ", " : ""}params: OperationListAllQuery<${JSON.stringify(id)}> & { fields: string }, options?: RequestOptions): AsyncGenerator<SparseResult<OperationListItem<${JSON.stringify(id)}>>, void, undefined> {\n    yield* await this.${entry.methodName}Projected(${entry.pathParams.join(", ")}${entry.pathParams.length > 0 ? ", " : ""}params, options);\n  }\n`,
        );
      }
    } else if (entry.returnsBytes) {
      if (entry.hasQuery) usedTypes.add("OperationQuery");
      methods.push(
        `${docComment(summary, description, footer)}  ${entry.methodName}(${args.join(", ")}): Promise<Uint8Array> {\n    return this.client.requestBytes({ ${requestFields.join(", ")} });\n  }\n`,
      );
    } else if (entry.isFileExport) {
      if (entry.hasQuery) usedTypes.add("OperationQuery");
      usedTypes.add("FileExportResult");
      usedTypes.add("OperationResult");
      usedTypes.add("OperationSuccess");
      const formatType = entry.formatInBody
        ? `OperationBody<${JSON.stringify(id)}>`
        : `OperationQuery<${JSON.stringify(id)}>`;
      const genericBodyArg = entry.formatInBody
        ? `body: OperationBody<${JSON.stringify(id)}> & { format: Format }`
        : bodyArg;
      const genericParamsArg = entry.formatInBody
        ? paramsArg
        : `params: OperationQuery<${JSON.stringify(id)}> & { format: Format }`;
      const genericArgs = [
        ...pathArgs,
        genericBodyArg,
        genericParamsArg,
        optionsArg,
      ]
        .filter(Boolean)
        .join(", ");
      methods.push(
        `${docComment(summary, description, footer)}  ${entry.methodName}<Format extends NonNullable<${formatType}["format"]>>(${genericArgs}): Promise<FileExportResult<Format, OperationResult<${JSON.stringify(id)}>>>;\n  ${entry.methodName}(${args.join(", ")}): Promise<unknown>;\n  ${entry.methodName}(${args.join(", ")}): Promise<unknown> {\n    return this.client.request<OperationSuccess<${JSON.stringify(id)}>>({ ${requestFields.join(", ")} });\n  }\n`,
      );
    } else if (entry.hasFieldsParam && !entry.hasBody) {
      usedTypes.add("OperationQuery");
      usedTypes.add("OperationResult");
      usedTypes.add("OperationSuccess");
      usedTypes.add("SparseResult");
      const queryType = `OperationQuery<${JSON.stringify(id)}>`;
      const optional = entry.queryRequired ? "" : "?";
      const withFieldsArgs = [
        ...pathArgs,
        `params: ${queryType} & { fields: string }`,
        optionsArg,
      ].join(", ");
      const withoutFieldsArgs = [
        ...pathArgs,
        `params${optional}: ${queryType} & { fields?: undefined }`,
        optionsArg,
      ].join(", ");
      const broadArgs = [
        ...pathArgs,
        `params${optional}: ${queryType}`,
        optionsArg,
      ].join(", ");
      const implArgs = [...pathArgs, paramsArg, optionsArg]
        .filter(Boolean)
        .join(", ");
      methods.push(
        `${docComment(summary, description, footer)}  ${entry.methodName}(${withFieldsArgs}): Promise<SparseResult<OperationResult<${JSON.stringify(id)}>>>;\n  ${entry.methodName}(${withoutFieldsArgs}): Promise<OperationResult<${JSON.stringify(id)}>>;\n  ${entry.methodName}(${broadArgs}): Promise<SparseResult<OperationResult<${JSON.stringify(id)}>>>;\n  ${entry.methodName}(${implArgs}): Promise<OperationResult<${JSON.stringify(id)}>> {\n    return this.client.request<OperationSuccess<${JSON.stringify(id)}>>({ ${requestFields.join(", ")} });\n  }\n`,
      );
    } else {
      if (entry.hasQuery) usedTypes.add("OperationQuery");
      usedTypes.add("OperationResult");
      usedTypes.add("OperationSuccess");
      methods.push(
        `${docComment(summary, description, footer)}  ${entry.methodName}(${args.join(", ")}): Promise<OperationResult<${JSON.stringify(id)}>> {\n    return this.client.request<OperationSuccess<${JSON.stringify(id)}>>({ ${requestFields.join(", ")} });\n  }\n`,
      );
    }

    if (entry.nestedIterator) {
      usedTypes.add("OperationListAllQuery");
      usedTypes.add("OperationResult");
      const nested = entry.nestedIterator;
      const cursorVars = nested.cursorParams
        .map((param) => `let ${param}: string | undefined;`)
        .join("\n      ");
      const cursorSpread = nested.cursorParams
        .map((param) => `...(${param} === undefined ? {} : { ${param} })`)
        .join(", ");
      const cursorNext = nested.cursorFields
        ? nested.cursorFields
            .map(
              (field, index) =>
                `${nested.cursorParams[index]} = next.${field};`,
            )
            .join("\n        ")
        : `${nested.cursorParams[0]} = next;`;
      methods.push(
        `${docComment(`Iterate ${summary || id}`, "Follows the nested cursor until it is exhausted.", footer)}  async *${entry.nestedIteratorName}(${[...pathArgs, `params?: OperationListAllQuery<${JSON.stringify(id)}>`, "options?: RequestOptions"].join(", ")}): AsyncGenerator<OperationResult<${JSON.stringify(id)}>[${JSON.stringify(nested.items)}][number], void, undefined> {\n      ${cursorVars}\n      const seen = new Set<string>();\n      for (;;) {\n        const page = await this.${entry.methodName}(${entry.pathParams.join(", ")}${entry.pathParams.length > 0 ? ", " : ""}{ ...(params ?? {}), ${cursorSpread} }, options);\n        yield* page.${nested.items};\n        const next = page.nextCursor;\n        if (!next) return;\n        const nextKey = JSON.stringify(next);\n        if (seen.has(nextKey)) throw new HvelvError("Cursor pagination repeated a page.");\n        seen.add(nextKey);\n        ${cursorNext}\n      }\n    }\n`,
      );
    }

    if (entry.isList) {
      const listAllParams = entry.hasQuery
        ? `params${entry.queryRequired ? "" : "?"}: OperationListAllQuery<${JSON.stringify(id)}>`
        : "";
      const listAllArgs = [
        ...pathArgs,
        bodyArg,
        listAllParams,
        optionsArg,
      ].filter(Boolean);
      const callArgs = [...entry.pathParams];
      if (entry.hasBody || entry.formDataBody) callArgs.push("body");
      if (entry.hasQuery) callArgs.push("params");
      callArgs.push("options");
      methods.push(
        `${docComment(`Iterate ${summary || id}`, "Follows the page's direction and fetches the next page automatically.", footer)}  async *${entry.listAllName}(${listAllArgs.join(", ")}): AsyncGenerator<OperationListItem<${JSON.stringify(id)}>, void, undefined> {\n    yield* await this.${entry.methodName}(${callArgs.join(", ")});\n  }\n`,
      );
      usedTypes.add("OperationListAllQuery");
    }
  }

  const importNames = [...usedTypes].sort();
  const helperImport = importNames
    .filter((name) => name !== "RequestExecutor" && name !== "RequestOptions")
    .join(",\n  ");
  const usesPagination = group.entries.some((entry) => entry.isList);
  const usesNestedIterator = group.entries.some(
    (entry) => entry.nestedIterator,
  );
  const imports = [
    `import type { RequestExecutor, RequestOptions } from "../../request.js";`,
    usesNestedIterator ? `import { HvelvError } from "../../errors.js";` : "",
    helperImport
      ? `import type {\n  ${helperImport},\n} from "../../operation.js";`
      : "",
    usesPagination
      ? `import { withPagePosition } from "../../pagination.js";`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const tagDescription = tagDescriptions.get(group.tag) ?? "";
  const source = `// @generated by packages/sdk/scripts/generate.mjs from openapi.json. Do not edit manually.\n\n${imports}\n\n${docComment("", tagDescription, "")}export class ${group.className} {\n  private readonly client: RequestExecutor;\n\n  constructor(client: RequestExecutor) {\n    this.client = client;\n  }\n\n${methods.join("\n")}}\n`;
  await writeFile(join(resourcesDir, group.fileName), source, "utf8");
}

const resourceExports = sortedGroups
  .map(
    (group) => `export { ${group.className} } from "./${group.property}.js";`,
  )
  .join("\n");
const resourceImports = sortedGroups
  .map(
    (group) => `import { ${group.className} } from "./${group.property}.js";`,
  )
  .join("\n");
const resourceFields = sortedGroups
  .map((group) => `  readonly ${group.property}: ${group.className};`)
  .join("\n");
const resourceAssignments = sortedGroups
  .map(
    (group) => `    this.${group.property} = new ${group.className}(client);`,
  )
  .join("\n");

await writeFile(
  join(resourcesDir, "index.ts"),
  `// @generated by packages/sdk/scripts/generate.mjs from openapi.json. Do not edit manually.\n\nimport type { RequestExecutor } from "../../request.js";\n\n${resourceImports}\n\n/** Every API resource namespace, attached to HvelvClient. */\nexport class HvelvResources {\n${resourceFields}\n\n  constructor(client: RequestExecutor) {\n${resourceAssignments}\n  }\n}\n\n${resourceExports}\n`,
  "utf8",
);

console.log(
  `Generated @hvelv/sdk: ${operations.length} operations, ${sortedGroups.length} resources.`,
);
