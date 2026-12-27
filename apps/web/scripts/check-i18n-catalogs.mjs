// Asserts every real locale has a translation for every extracted message
// and that all translations are valid ICU messages.

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { compileMessage } from "@lingui/message-utils/compileMessage";

const localesDir = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "locales",
);
const EXCLUDED = new Set(["en.po", "pseudo-en.po"]);

/**
 * @typedef {{ msgid: string, fuzzy: boolean, values: Record<string, string> }} PoEntry
 */

/**
 * @param {string} text
 * @returns {PoEntry[]}
 */
function parsePo(text) {
  /** @type {PoEntry[]} */
  const entries = [];
  /** @type {string | null} */
  let msgid = null;
  /** @type {Record<string, string>} */
  let values = {};
  let fuzzy = false;
  /** @type {string | null} */
  let field = null;

  const flush = () => {
    if (msgid !== null) entries.push({ msgid, fuzzy, values });
    msgid = null;
    values = {};
    fuzzy = false;
    field = null;
  };

  for (const raw of text.split("\n")) {
    const line = raw.replace(/\r$/, "");
    if (line.startsWith("#~ ")) continue;
    if (line.startsWith("#")) {
      if (line.includes(", fuzzy") || line.trim() === "# fuzzy") fuzzy = true;
      continue;
    }
    if (!line.trim()) {
      flush();
      continue;
    }
    const match = line.match(/^(msgid|msgstr(?:\[\d+\])?)\s+"(.*)"$/);
    if (match) {
      field = match[1] ?? null;
    } else if (!line.startsWith('"')) {
      continue;
    }
    const key = field;
    if (!key) continue;
    const chunk = match ? (match[2] ?? "") : line.slice(1, -1);
    values[key] = (values[key] ?? "") + chunk;
    if (key === "msgid") msgid = values[key];
  }
  flush();
  return entries;
}

const files = readdirSync(localesDir)
  .filter((name) => name.endsWith(".po") && !EXCLUDED.has(name))
  .sort();

const problems = [];
for (const file of files) {
  const entries = parsePo(readFileSync(join(localesDir, file), "utf8"));
  const missing = [];
  for (const entry of entries) {
    const label = entry.msgid.slice(0, 90);
    if (entry.fuzzy) {
      problems.push(`${file}: fuzzy entry: ${label}`);
      continue;
    }
    const pairs = Object.entries(entry.values).filter(([key]) =>
      key.startsWith("msgstr"),
    );
    if (!pairs.length || pairs.every(([, value]) => !value.trim())) {
      missing.push(label);
      continue;
    }
    for (const [key, value] of pairs) {
      if (!value.trim()) {
        problems.push(`${file}: empty ${key} in plural entry: ${label}`);
        continue;
      }
      try {
        compileMessage(value);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        problems.push(`${file}: invalid ICU in ${label} (${key}): ${message}`);
      }
    }
  }
  if (missing.length) {
    problems.push(
      `${file}: ${missing.length} untranslated message(s), first: ${missing[0]}`,
    );
  }
}

if (problems.length) {
  console.error(`i18n catalog check failed (${problems.length} issues):`);
  for (const problem of problems.slice(0, 40)) {
    console.error(`  - ${problem}`);
  }
  if (problems.length > 40) {
    console.error(`  ... and ${problems.length - 40} more`);
  }
  process.exit(1);
}
console.log(
  `i18n catalogs verified: ${files.length} locales fully translated.`,
);
