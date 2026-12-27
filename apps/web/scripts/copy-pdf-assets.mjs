import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const appRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(appRoot, "public/pdfjs");
const uiRequire = createRequire(
  join(appRoot, "../../packages/ui/package.json"),
);

function resolvePdfjsDistRoot() {
  const candidates = [];

  try {
    candidates.push(dirname(require.resolve("pdfjs-dist/package.json")));
  } catch {}

  try {
    const reactPdfEntry = require.resolve("react-pdf");
    candidates.push(
      dirname(
        require.resolve("pdfjs-dist/package.json", {
          paths: [dirname(reactPdfEntry)],
        }),
      ),
    );
  } catch {}

  return candidates.find((root) =>
    existsSync(join(root, "build/pdf.worker.min.mjs")),
  );
}

const pdfjsRoot = resolvePdfjsDistRoot();

if (!pdfjsRoot) {
  throw new Error(
    "[copy-pdf-assets] pdfjs-dist is required; install dependencies before building.",
  );
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

/** @type {Array<[string, string]>} */
const copies = [
  ["build/pdf.worker.min.mjs", "pdf.worker.min.mjs"],
  ["cmaps", "cmaps"],
  ["standard_fonts", "standard_fonts"],
];

for (const [srcRel, destRel] of copies) {
  const from = join(pdfjsRoot, srcRel);
  const to = join(outDir, destRel);

  if (!existsSync(from)) {
    throw new Error(`[copy-pdf-assets] Required asset is missing: ${from}`);
  }

  cpSync(from, to, { recursive: true, force: true });
}

console.log(
  "[copy-pdf-assets] Copied worker, cmaps, and fonts to public/pdfjs/",
);

const sheetsWasmOutDir = join(appRoot, "public/sheets-wasm");

function resolveSheetsWasm() {
  try {
    const packagePath = uiRequire.resolve("@extend-ai/react-xlsx/package.json");
    const pkg = JSON.parse(readFileSync(packagePath, "utf8"));
    const file = uiRequire.resolve(
      "@extend-ai/react-xlsx/duke_sheets_wasm_bg.wasm",
    );

    if (typeof pkg.version !== "string" || pkg.version.length === 0) {
      throw new Error("The XLSX package has no version.");
    }
    if (!existsSync(file)) {
      throw new Error(`The XLSX WASM export is missing: ${file}`);
    }

    return { file, version: pkg.version };
  } catch (error) {
    throw new Error(
      "[copy-pdf-assets] @extend-ai/react-xlsx and its exported WASM asset are required.",
      { cause: error },
    );
  }
}

const sheetsWasm = resolveSheetsWasm();
const sheetsWasmFileName = `duke_sheets_wasm_bg-${sheetsWasm.version}.wasm`;

rmSync(sheetsWasmOutDir, { recursive: true, force: true });
mkdirSync(sheetsWasmOutDir, { recursive: true });
cpSync(sheetsWasm.file, join(sheetsWasmOutDir, sheetsWasmFileName), {
  force: true,
});

console.log(
  `[copy-pdf-assets] Copied @extend-ai/react-xlsx ${sheetsWasm.version} WASM to public/sheets-wasm/${sheetsWasmFileName}`,
);
