import js from "@eslint/js";
import eslintConfigPrettier from "eslint-config-prettier";
import turboPlugin from "eslint-plugin-turbo";
import tseslint from "typescript-eslint";

// Small, meaningful names and comments only. Comments state the essential
// "why" in at most a few lines; declaration names are concise and domain-
// specific (single letters and vague words are fine only in tiny scopes).
const GENERATED_RE = /@generated|auto-generated|do not edit manually/i;
const DIRECTIVE_RE =
  /eslint-(?:disable|enable)(?:-next-line|-line)?\b|@ts-(?:ignore|expect-error|nocheck)\b|istanbul\s+ignore\b|prettier-ignore\b|@license\b|@generated\b|spdx\b|copyright\b|\bnolint\b|@vite-ignore\b|webpack(?:ChunkName|Ignore)\b/i;
const VAGUE_NAMES = new Set([
  "data",
  "temp",
  "tmp",
  "obj",
  "val",
  "str",
  "res",
  "ret",
  "utils",
  "util",
  "helper",
  "helpers",
  "misc",
  "thing",
  "stuff",
  "foo",
  "bar",
]);
const VAGUE_SUFFIX_RE = /(Impl|Utils|Util|Helpers)$/;
const MAX_NAME_LENGTH = 40;

/** @param {unknown} context */
const isGenerated = (context) =>
  GENERATED_RE.test(
    // ESLint core's generic SourceCode type omits the espree getText API.
    /** @type {{ sourceCode: { getText(...args: Array<unknown>): string } }} */ (
      context
    ).sourceCode
      .getText()
      .slice(0, 2000),
  );

/** @typedef {{ type: string, parent?: AstNode }} AstNode */

/** @type {import("eslint").ESLint.Plugin} */
const stylePlugin = {
  rules: {
    "comment-size": {
      meta: {
        type: "suggestion",
        schema: [
          {
            type: "object",
            properties: {
              maxBlockLines: { type: "number" },
              maxRunLines: { type: "number" },
              maxBlockChars: { type: "number" },
            },
            additionalProperties: false,
          },
        ],
        messages: {
          block:
            "Comment block is {{lines}} lines / {{chars}} chars (max {{maxLines}} lines, {{maxChars}} chars). Keep the essential why in 1-2 lines.",
          run: "Comment run is {{lines}} lines (max {{maxLines}}). Keep the essential why in 1-2 lines.",
        },
      },
      create(context) {
        const options =
          /** @type {{ maxBlockLines?: number, maxRunLines?: number, maxBlockChars?: number }} */ (
            context.options[0] ?? {}
          );
        const sourceCode =
          /** @type {{ getAllComments(): Array<{ type: string, value: string, loc: { start: { line: number, column: number }, end: { line: number, column: number } } }>, lines: string[] }} */ (
            /** @type {unknown} */ (context.sourceCode)
          );
        const maxBlockLines = options.maxBlockLines ?? 3;
        const maxRunLines = options.maxRunLines ?? 3;
        const maxBlockChars = options.maxBlockChars ?? 320;
        return {
          Program() {
            if (isGenerated(context)) return;
            const comments = sourceCode.getAllComments();
            /** @type {Array<{ value: string, loc: { start: { line: number, column: number }, end: { line: number, column: number } } }>} */
            let run = [];
            const flushRun = () => {
              if (
                run.length > maxRunLines &&
                !run.some((comment) => DIRECTIVE_RE.test(comment.value))
              ) {
                const first = run[0];
                const last = run.at(-1);
                if (first?.loc && last?.loc) {
                  context.report({
                    loc: { start: first.loc.start, end: last.loc.end },
                    messageId: "run",
                    data: { lines: run.length, maxLines: maxRunLines },
                  });
                }
              }
              run = [];
            };
            for (const comment of comments) {
              if (comment.type === "Block") {
                flushRun();
                const lines = comment.loc.end.line - comment.loc.start.line + 1;
                const chars = comment.value.length + 4;
                if (
                  (lines > maxBlockLines || chars > maxBlockChars) &&
                  !DIRECTIVE_RE.test(comment.value)
                ) {
                  context.report({
                    node: comment,
                    messageId: "block",
                    data: {
                      lines,
                      chars,
                      maxLines: maxBlockLines,
                      maxChars: maxBlockChars,
                    },
                  });
                }
              } else {
                // Only standalone lines form a prose run; trailing labels on
                // consecutive code lines (lookup tables) are not a run.
                const lineText =
                  sourceCode.lines[comment.loc.start.line - 1] ?? "";
                const standalone =
                  lineText.slice(0, comment.loc.start.column).trim() === "";
                const prev = run.at(-1);
                if (
                  standalone &&
                  prev &&
                  comment.loc.start.line === prev.loc.end.line + 1
                ) {
                  run.push(comment);
                } else {
                  flushRun();
                  run = standalone ? [comment] : [];
                }
              }
            }
            flushRun();
          },
        };
      },
    },
    "declaration-name": {
      meta: {
        type: "suggestion",
        schema: [],
        messages: {
          vague:
            "'{{name}}' is vague for a declaration. Use a short domain name (single letters and generic words are only for tiny local scopes).",
          suffix:
            "'{{name}}' ends with a vague suffix (Impl/Util/Helper). Name the domain role instead.",
          long: "'{{name}}' is {{length}} chars (max {{max}}). Shorten it without losing meaning.",
          single:
            "'{{name}}' is a single letter at module/API scope. Use a short meaningful name.",
        },
      },
      create(context) {
        let generated = false;
        /** @param {{ type?: string, name?: string } | null | undefined} idNode
         * @param {{ scope?: boolean, exported?: boolean }} [options] */
        const check = (idNode, options) => {
          const { scope, exported = false } = options ?? {};
          if (generated || !idNode || idNode.type !== "Identifier") return;
          const name = idNode.name;
          if (!name) return;
          if (name.length > MAX_NAME_LENGTH) {
            context.report({
              node: idNode,
              messageId: "long",
              data: { name, length: name.length, max: MAX_NAME_LENGTH },
            });
            return;
          }
          if (!scope) return;
          if (VAGUE_NAMES.has(name.toLowerCase())) {
            context.report({
              node: idNode,
              messageId: "vague",
              data: { name },
            });
          } else if (VAGUE_SUFFIX_RE.test(name)) {
            context.report({
              node: idNode,
              messageId: "suffix",
              data: { name },
            });
          } else if (name.length === 1 && !exported) {
            context.report({
              node: idNode,
              messageId: "single",
              data: { name },
            });
          }
        };
        /** @param {AstNode} node */
        const isTopLevel = (node) => {
          let parent = node.parent;
          while (
            parent &&
            ![
              "Program",
              "FunctionDeclaration",
              "FunctionExpression",
              "ArrowFunctionExpression",
            ].includes(parent.type)
          ) {
            parent = parent.parent;
          }
          return parent?.type === "Program";
        };
        /** @param {AstNode} node */
        const isExported = (node) => {
          let parent = node.parent;
          while (parent && parent.type !== "Program") {
            if (parent.type.startsWith("Export")) return true;
            parent = parent.parent;
          }
          return false;
        };
        /** @param {{ params?: ReadonlyArray<{ type: string, parameter?: { type: string, name?: string } }> }} node */
        const checkParams = (node) => {
          for (const param of node.params ?? []) {
            const target =
              param.type === "TSParameterProperty" ? param.parameter : param;
            check(target?.type === "Identifier" ? target : null, {
              scope: false,
            });
          }
        };
        return {
          Program() {
            generated = isGenerated(context);
          },
          FunctionDeclaration: (node) => {
            check(node.id, { scope: true });
            checkParams(node);
          },
          FunctionExpression: (node) => {
            check(node.id, { scope: false });
            checkParams(node);
          },
          ArrowFunctionExpression: (node) => checkParams(node),
          ClassDeclaration: (node) => check(node.id, { scope: true }),
          TSInterfaceDeclaration: (node) => check(node.id, { scope: true }),
          TSTypeAliasDeclaration: (node) => check(node.id, { scope: true }),
          TSEnumDeclaration: (node) => check(node.id, { scope: true }),
          VariableDeclarator: (node) => {
            const top = isTopLevel(node);
            check(node.id, {
              scope: top,
              exported: top && isExported(node),
            });
          },
          "MethodDefinition[key], PropertyDefinition[key]": (node) =>
            check(node.key, { scope: false }),
        };
      },
    },
    "no-unsafe-keyboard-key": {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          unsafe:
            "Keyboard events can arrive without a `key` (synthetic/extension events). Use keyboardKey(event) from @hvelv/shared/lib/keyboard instead of calling string methods on event.key.",
        },
      },
      create(context) {
        const sourceCode = /** @type {unknown} */ (context.sourceCode);
        const services =
          /** @type {{ parserServices?: { program?: import("typescript").Program; esTreeNodeToTSNodeMap?: Map<unknown, import("typescript").Node> } }} */ (
            sourceCode
          ).parserServices;
        const program = services?.program;
        const toTsNode = services?.esTreeNodeToTSNodeMap;
        if (!program || !toTsNode) return {};
        const checker = program.getTypeChecker();
        /** @param {any} node */
        const isKeyboardEvent = (node) => {
          const tsNode = toTsNode.get(node);
          if (!tsNode) return false;
          const type = checker.getTypeAtLocation(tsNode);
          /** @type {import("typescript").Type[]} */
          const parts = type.isUnion() ? type.types : [type];
          return parts.some((part) =>
            ["key", "code", "altKey", "ctrlKey", "metaKey", "shiftKey"].every(
              (name) => checker.getPropertyOfType(part, name) !== undefined,
            ),
          );
        };
        return {
          /** @param {any} node */
          MemberExpression(node) {
            if (
              node.computed ||
              node.optional ||
              node.property.type !== "Identifier" ||
              node.property.name !== "key"
            ) {
              return;
            }
            const parent = node.parent;
            const risky =
              (parent.type === "MemberExpression" &&
                parent.object === node &&
                !parent.optional) ||
              (parent.type === "CallExpression" && parent.callee === node);
            if (!risky || !isKeyboardEvent(node.object)) return;
            context.report({ node, messageId: "unsafe" });
          },
        };
      },
    },
  },
};

/** @type {import("eslint").Linter.Config[]} */
export const config = [
  js.configs.recommended,
  eslintConfigPrettier,
  ...tseslint.configs.recommended,
  {
    plugins: {
      turbo: turboPlugin,
      "hvelv-style": stylePlugin,
    },
    rules: {
      "turbo/no-undeclared-env-vars": "warn",
      "hvelv-style/comment-size": [
        "error",
        { maxBlockLines: 3, maxRunLines: 3, maxBlockChars: 320 },
      ],
      "hvelv-style/declaration-name": "error",
      "hvelv-style/no-unsafe-keyboard-key": "error",
      // Comment lines stay readable; code width stays Prettier's job.
      "max-len": [
        "error",
        {
          code: 10000,
          comments: 120,
          ignoreUrls: true,
          ignoreRegExpLiterals: true,
          ignoreTrailingComments: true,
        },
      ],
      "no-console": ["warn", { allow: ["warn", "error"] }],
      // Loose equality coerces silently; `== null` stays idiomatic.
      eqeqeq: ["error", "always", { null: "ignore" }],
      "prefer-const": "error",
      "no-var": "error",
      // Airbnb core guards: dynamic code, legacy constructors, and clear syntax.
      // Formatting stays Prettier's job; repo-specific rules follow below.
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
      "no-new-object": "error",
      "no-new-wrappers": "error",
      "no-useless-constructor": "error",
      "array-callback-return": "error",
      "default-param-last": "error",
      "no-else-return": ["error", { allowElseIf: true }],
      "no-multi-assign": "error",
      "no-unneeded-ternary": "error",
      "object-shorthand": ["error", "properties"],
      "prefer-exponentiation-operator": "error",
      "prefer-object-spread": "error",
      "prefer-template": "error",
      // Merge `import type` with value imports via inline `type`: two statements
      // from one module split the source of truth and duplicate the specifier.
      "no-duplicate-imports": "error",
      // <button> defaults to submit; require explicit type.
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "JSXElement[opening.name.name='button']:not(JSXAttribute[name.name='type']):not(JSXOpeningElement > JSXSpreadAttribute)",
          message:
            'Use explicit type="button" or type="submit" on <button> (default is submit).',
        },
      ],
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
          destructuredArrayIgnorePattern: "^_",
          ignoreRestSiblings: true,
        },
      ],
    },
  },
  {
    files: ["**/*.ts", "**/*.tsx"],
    ignores: [
      // Build configs excluded from their package tsconfig: no type
      // information is available for the type-aware rules below.
      "**/tsup.config.ts",
    ],
    languageOptions: {
      parserOptions: {
        projectService: true,
      },
    },
    rules: {
      // An unawaited promise is a silent failure: errors vanish and writes
      // may never happen. These two rules catch what tests usually miss.
      "@typescript-eslint/no-floating-promises": "error",
      // Async callbacks in void positions swallow rejections; JSX attributes
      // are exempt because React handlers are routinely async.
      "@typescript-eslint/no-misused-promises": [
        "error",
        { checksVoidReturn: { attributes: false } },
      ],
      "@typescript-eslint/await-thenable": "error",
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unnecessary-boolean-literal-compare": "error",
      "@typescript-eslint/no-deprecated": "error",
      "@typescript-eslint/no-unsafe-enum-comparison": "error",
      "@typescript-eslint/no-redundant-type-constituents": "error",
      "@typescript-eslint/only-throw-error": "error",
      "@typescript-eslint/restrict-plus-operands": "error",
      "@typescript-eslint/prefer-string-starts-ends-with": "error",
      "@typescript-eslint/prefer-promise-reject-errors": "error",
      "@typescript-eslint/require-array-sort-compare": "error",
      "@typescript-eslint/unbound-method": "error",
      "@typescript-eslint/use-unknown-in-catch-callback-variable": "error",
      "@typescript-eslint/no-base-to-string": "error",
      "@typescript-eslint/no-unnecessary-type-parameters": "error",
      // `!` must come from narrowing or a fail-closed guard, never a guess —
      // in client code too, where an undefined id/enabled-flag refactor is
      // exactly how these used to slip in.
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/no-unnecessary-type-assertion": "error",
      // Implicit `any` from library signatures (Response.json(), JSON.parse,
      // DOM replacer args) is still `any`: consuming it silently opts out of
      // the type system. Route it through `unknown` + narrowing instead.
      "@typescript-eslint/no-unsafe-assignment": "error",
      "@typescript-eslint/no-unsafe-call": "error",
      "@typescript-eslint/no-unsafe-member-access": "error",
      "@typescript-eslint/no-unsafe-return": "error",
      "@typescript-eslint/no-unsafe-argument": "error",
      // Dead conditions hide real runtime variance: if the types say a
      // value is always present/truthy, the defensive code is removed so
      // type changes surface here instead of being silently masked.
      "@typescript-eslint/no-unnecessary-condition": [
        "error",
        { allowConstantLoopConditions: true },
      ],
      // Template literals silently stringify objects to "[object Object]";
      // numbers are fine, everything else must be explicitly converted.
      "@typescript-eslint/restrict-template-expressions": [
        "error",
        { allowNumber: true },
      ],
      // A new union member must not silently fall through a switch.
      // Defensive `default:` clauses stay allowed on exhaustive switches.
      "@typescript-eslint/switch-exhaustiveness-check": [
        "error",
        { allowDefaultCaseForExhaustiveSwitch: true },
      ],
    },
  },
  {
    ignores: ["dist/**"],
  },
  {
    files: ["**/*.mjs", "**/scripts/**", "**/*.task.ts"],
    rules: {
      "no-console": "off",
    },
  },
];
