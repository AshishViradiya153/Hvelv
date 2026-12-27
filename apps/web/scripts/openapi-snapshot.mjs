// Starts the web app, reads the OpenAPI registry, and checks the SDK snapshot.
// Usage: node scripts/openapi-snapshot.mjs [--write]

import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
);
const snapshotPath = join(repoRoot, "packages", "sdk", "openapi.json");
const write = process.argv.includes("--write");
const port = Number(process.env["OPENAPI_PORT"] ?? 3123);

/** @param {number} ms @returns {Promise<void>} */
const delay = (ms) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/** @type {import("node:child_process").ChildProcess | undefined} */
let child;
let childLog = "";

/** @returns {Promise<unknown>} */
async function fetchDocument() {
  const deadline = Date.now() + 120_000;
  let lastError = "not started";
  while (Date.now() < deadline) {
    if (child?.exitCode !== null && child?.exitCode !== undefined) {
      throw new Error(`Next dev exited with code ${child.exitCode}.`);
    }
    try {
      const response = await fetch(
        `http://127.0.0.1:${port}/api/v1/openapi.json`,
      );
      if (response.ok) {
        const document = await response.json();
        if (
          document &&
          typeof document === "object" &&
          "openapi" in document &&
          "paths" in document
        ) {
          return document;
        }
        lastError = "unexpected OpenAPI document";
      } else {
        lastError = `HTTP ${response.status}`;
      }
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await delay(500);
  }
  throw new Error(`Could not read the OpenAPI document: ${lastError}`);
}

function stopServer() {
  if (child?.pid === undefined) return;
  const killTarget = process.platform === "win32" ? child.pid : -child.pid;
  try {
    process.kill(killTarget, "SIGTERM");
  } catch {
    // Already gone.
  }
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    stopServer();
    process.exit(130);
  });
}

try {
  child = spawn(
    "pnpm",
    ["--filter", "@hvelv/web", "exec", "next", "dev", "-p", String(port)],
    {
      cwd: repoRoot,
      detached: process.platform !== "win32",
      env: { ...process.env, OPENAPI_DUMP: "1" },
      stdio: ["ignore", "ignore", "pipe"],
    },
  );
  child.stderr?.on("data", (chunk) => {
    childLog = `${childLog}${chunk}`.slice(-4000);
  });
  const document = await fetchDocument();
  const next = `${JSON.stringify(document, null, 2)}\n`;
  if (write) {
    writeFileSync(snapshotPath, next);
    console.log(`Wrote ${snapshotPath}`);
  } else {
    const current = readFileSync(snapshotPath, "utf8");
    if (current !== next) {
      console.error(
        "OpenAPI snapshot is stale. Run `pnpm openapi:sync` and regenerate the SDK.",
      );
      process.exitCode = 1;
    } else {
      console.log("OpenAPI snapshot is current.");
    }
  }
} catch (error) {
  if (childLog) console.error(childLog.trim());
  throw error;
} finally {
  stopServer();
  if (child?.pid !== undefined && child.exitCode === null) {
    await Promise.race([
      new Promise((resolve) => child?.once("exit", resolve)),
      delay(5000),
    ]);
  }
  if (child?.pid !== undefined && child.exitCode === null) {
    try {
      process.kill(
        process.platform === "win32" ? child.pid : -child.pid,
        "SIGKILL",
      );
    } catch {
      // Already gone.
    }
  }
}
