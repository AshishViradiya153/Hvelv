import "server-only";

import { spawn } from "child_process";

class SpawnError extends Error {
  stdout: string;
  stderr: string;
  exitCode: number;

  constructor(label: string, exitCode: number, stdout: string, stderr: string) {
    super(`${label} failed with exit code ${exitCode}`);
    this.name = "SpawnError";
    this.exitCode = exitCode;
    this.stdout = stdout;
    this.stderr = stderr;
  }
}

/** Long-running transcodes get a generous ceiling above any single
 * legitimate ffmpeg invocation; hung processes die instead of holding
 * the worker slot until the platform task timeout. */
const DEFAULT_TIMEOUT_MS = 30 * 60_000;
const MAX_CAPTURE_BYTES = 4 * 1024 * 1024;

export function spawnCmd(
  command: string,
  args: string[],
  label = command,
  options: {
    timeoutMs?: number | undefined;
    signal?: AbortSignal | undefined;
  } = {},
): Promise<{ stdout: string; stderr: string }> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  if (options.signal?.aborted) {
    return Promise.reject(new DOMException("Aborted", "AbortError"));
  }
  return new Promise((resolve, reject) => {
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    let captured = 0;
    let settled = false;
    let timedOut = false;

    let aborted = false;
    const onAbort = () => {
      aborted = true;
      timedOut = true;
      child.kill("SIGKILL");
    };
    const settle = (fn: () => void) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      options.signal?.removeEventListener("abort", onAbort);
      fn();
    };
    const capture = (target: Buffer[], chunk: Buffer) => {
      if (captured >= MAX_CAPTURE_BYTES) return;
      const remaining = MAX_CAPTURE_BYTES - captured;
      const next =
        chunk.length > remaining ? chunk.subarray(0, remaining) : chunk;
      target.push(next);
      captured += next.length;
    };

    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    options.signal?.addEventListener("abort", onAbort, { once: true });
    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            timedOut = true;
            child.kill("SIGKILL");
          }, timeoutMs)
        : null;

    child.stdout.on("data", (chunk: Buffer) => capture(stdoutChunks, chunk));
    child.stderr.on("data", (chunk: Buffer) => capture(stderrChunks, chunk));

    child.on("error", (error) => settle(() => reject(error)));

    child.on("close", (code) => {
      const stdout = Buffer.concat(stdoutChunks).toString("utf-8");
      const stderr = Buffer.concat(stderrChunks).toString("utf-8");
      const exitCode = code ?? 1;
      settle(() => {
        if (aborted) {
          reject(new DOMException("Aborted", "AbortError"));
          return;
        }
        if (timedOut) {
          reject(new Error(`${label} timed out after ${timeoutMs}ms`));
          return;
        }
        if (exitCode !== 0) {
          reject(new SpawnError(label, exitCode, stdout, stderr));
          return;
        }
        resolve({ stdout, stderr });
      });
    });
  });
}
