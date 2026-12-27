#!/usr/bin/env node
/** Local development Postgres without Docker. Usage: `pnpm db:up` / `pnpm db:down`. */
import "./lib/loadEnv.mjs";

import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { connect } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = process.env["DEV_DB_DIR"] || join(root, ".dev-postgres");
const port = Number(process.env["DEV_DB_PORT"] || 5432);
const user = process.env["DEV_DB_USER"] || "hvelv";
const password = process.env["DEV_DB_PASSWORD"] || "hvelv";
const database = process.env["DEV_DB_NAME"] || "hvelv";
const runnerPidFile = join(dataDir, "runner.pid");

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`Invalid DEV_DB_PORT: ${process.env["DEV_DB_PORT"]}`);
  process.exit(1);
}

/** @param {number} port @returns {Promise<boolean>} */
function portIsOpen(port) {
  return new Promise((resolve) => {
    const socket = connect({ port, host: "127.0.0.1" });
    socket.setTimeout(800);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("timeout", () => {
      socket.destroy();
      resolve(false);
    });
    socket.once("error", () => resolve(false));
  });
}

/** @type {Partial<Record<NodeJS.Platform, Partial<Record<NodeJS.Architecture, string>>>>} */
const PLATFORM_PACKAGES = {
  darwin: {
    arm64: "@embedded-postgres/darwin-arm64",
    x64: "@embedded-postgres/darwin-x64",
  },
  linux: {
    arm64: "@embedded-postgres/linux-arm64",
    x64: "@embedded-postgres/linux-x64",
    arm: "@embedded-postgres/linux-arm",
    ia32: "@embedded-postgres/linux-ia32",
    ppc64: "@embedded-postgres/linux-ppc64",
  },
  win32: { x64: "@embedded-postgres/windows-x64" },
};

function stopRunner() {
  try {
    const pid = Number(readFileSync(runnerPidFile, "utf8").trim());
    if (Number.isInteger(pid) && pid > 0 && pid !== process.pid) {
      if (process.platform === "win32") {
        execFileSync("taskkill", ["/pid", String(pid), "/f", "/t"], {
          stdio: "ignore",
        });
      } else {
        const command = execFileSync(
          "ps",
          ["-p", String(pid), "-o", "command="],
          { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
        );
        if (command.includes("dev-postgres.mjs")) {
          process.kill(pid, "SIGTERM");
        }
      }
    }
  } catch {
    // Stale runner pid; nothing to stop.
  } finally {
    rmSync(runnerPidFile, { force: true });
  }
}

async function stopWithPgCtl() {
  const platformPackage = PLATFORM_PACKAGES[process.platform]?.[process.arch];
  if (!platformPackage) return false;

  const fromEmbedded = createRequire(
    createRequire(import.meta.url).resolve("embedded-postgres"),
  );
  const { pg_ctl } = await import(
    pathToFileURL(fromEmbedded.resolve(platformPackage)).href
  );

  try {
    execFileSync(pg_ctl, ["-D", dataDir, "stop", "-m", "fast"], {
      stdio: ["ignore", "inherit", "pipe"],
    });
  } catch (error) {
    const stderr =
      error instanceof Error && "stderr" in error
        ? String(error.stderr ?? "")
        : "";
    // pg_ctl treats a missing PID file as a stop failure; it just means the
    // server is already down. Keep real stop failures loud.
    if (
      /not running|no server running|PID file .* does not exist|Is server running\?/i.test(
        stderr,
      )
    ) {
      return true;
    }
    process.stderr.write(stderr);
    throw error;
  }
  return true;
}

if (process.argv.includes("--stop")) {
  stopRunner();
  if (!existsSync(join(dataDir, "PG_VERSION"))) {
    console.log("No local cluster at", dataDir);
    process.exit(0);
  }
  if (!(await stopWithPgCtl())) {
    console.error("Unsupported platform for pg_ctl.");
    process.exit(1);
  }
  console.log("Local Postgres stopped.");
  process.exit(0);
}

if (await portIsOpen(port)) {
  console.error(`Port ${port} is already in use. Run pnpm db:down first.`);
  process.exit(1);
}

mkdirSync(dataDir, { recursive: true });

const { default: EmbeddedPostgres } = await import("embedded-postgres");
const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user,
  password,
  port,
  persistent: true,
  authMethod: "scram-sha-256",
  autoRehydrateSymlinks: true,
});

if (!existsSync(join(dataDir, "PG_VERSION"))) await pg.initialise();
await pg.start();

const probe = pg.getPgClient();
await probe.connect();
const { rowCount } = await probe.query(
  "select 1 from pg_database where datname = $1",
  [database],
);
await probe.end();
if (rowCount === 0) await pg.createDatabase(database);

writeFileSync(runnerPidFile, String(process.pid));
console.log(
  `Local Postgres ready: postgresql://${user}@localhost:${port}/${database}`,
);
console.log("Press Ctrl-C to stop.");

const keepAlive = setInterval(() => {}, 60_000);
const shutdown = async () => {
  clearInterval(keepAlive);
  rmSync(runnerPidFile, { force: true });
  await pg.stop().catch(() => {});
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
