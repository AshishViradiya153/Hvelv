import lingui from "eslint-plugin-lingui";

// Only evidenced, non-copy literal classes are ignored; everything else
// must go through Lingui macros. Keep this list small: add an entry only
// when a real lint run proves the literal class is not user-facing copy.
export const linguiNoUnlocalizedStringsOptions = {
  ignore: [
    // Single lowercase/symbol token: identifiers, enums, keys, paths.
    "^(?![A-Z])\\S+$",
    // Constants and acronyms.
    "^[A-Z0-9_-]+$",
    "^use (client|server)$",
    // Brand name.
    "^Hvelv$",
    // Metadata title template separator ("%s | Hvelv").
    "^%s",
    // Media queries.
    "^\\((prefers-|min-|max-)",
    // CSS color functions.
    "^(rgba?|oklch|hsl|hsla|lab|lch|color-mix)\\(",
    // HTML markup templates.
    "^<",
    // CSS/code blocks embedded in strings.
    "[\\s\\S]*\\{[\\s\\S]*\\}[\\s\\S]*",
    // Authorization header value.
    "^Bearer(\\s|$)",
    // ISO-8601 time fragments in date template literals ("T12:00:00").
    "^T\\d{2}:",
    // Error class names ("ViewApiError").
    "^[A-Z]\\w*Error$",
    // Key labels and single-letter initials.
    "^(\\S|Del|Esc|Arrow(Up|Down|Left|Right)|Ctrl\\+\\S+)$",
    // Date/time format patterns (yyyy-MM-dd, HH:mm:ss).
    "^[HhMmSsYyDdAaPpQqEeWw:.,\\/\\s-]+$",
    // Cookie serialization ("k=v; k2=v2").
    "^[^;]*=[^;]*(;[^;]*=[^;]*)+$",
    // Icon component names stored as strings.
    "^Icon[A-Z]\\w*$",
  ],
  ignoreNames: [
    // className-style props/vars (values are class lists).
    { regex: { pattern: "class|cls", flags: "i" } },
    // data-* attributes.
    { regex: { pattern: "^data-" } },
    // UPPER_CASE constants.
    { regex: { pattern: "^[A-Z][A-Z0-9_]*$" } },
    // Log label/prefix props (developer logs, not UI copy).
    { regex: { pattern: "(LogLabel|LogPrefix|logLabel|logPrefix)$" } },
    // React display names.
    "displayName",
    // SVG path data.
    "d",
    // rel tokens.
    "rel",
    // UA/classification match strings (never displayed).
    "aliases",
    // CSS property values.
    {
      regex: {
        pattern:
          "^(style|margin|padding|border(Top|Bottom|Left|Right)?|boxShadow|backgroundColor|fontFamily|monoFamily|family|rootMargin|minWidth|maxWidth|minHeight|maxHeight|\\w*[Ff]ont\\w*)$",
      },
    },
  ],
  ignoreFunctions: [
    // Logging.
    "console.*",
    // Class-name composition.
    "cn",
    "clsx",
    "cva",
    "classNames",
    // Error constructors (technical invariants).
    "Error",
    "TypeError",
    "RangeError",
    "SyntaxError",
    "DOMException",
    // Lookup/matching APIs: args are keys, selectors, or match needles.
    "*.getPlugin",
    "*.includes",
    "*.join",
    "*.closest",
    "*.querySelector*",
    "*.setAttribute",
    "*.replace",
    "*.get",
    "*.supports",
    // Date formatting: args are format patterns.
    "*format*",
    "{matchMedia,*.matchMedia}",
    // Schema descriptions become API docs, not UI copy.
    "*.describe",
    // Example rows in downloadable CSV templates.
    "sampleRow",
  ],
};

/** @param {{ files: string[], ignores?: string[] }} scope
 * @returns {import("eslint").Linter.Config[]} */
export const linguiNoUnlocalizedStringsConfig = ({ files, ignores = [] }) => [
  {
    files,
    ...(ignores.length ? { ignores } : {}),
    plugins: {
      lingui: /** @type {import("eslint").ESLint.Plugin} */ (
        /** @type {unknown} */ (lingui)
      ),
    },
    rules: {
      "lingui/no-unlocalized-strings": [
        "error",
        linguiNoUnlocalizedStringsOptions,
      ],
    },
  },
  {
    files: ["**/*.stories.{ts,tsx}"],
    rules: {
      "lingui/no-unlocalized-strings": "off",
    },
  },
];
