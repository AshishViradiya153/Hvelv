import "server-only";

import { createHmac } from "node:crypto";
import type { DBAdapter } from "better-auth";

import { env } from "@/lib/env";

// Pepper ring (SESSION_TOKEN_PEPPER, fallback BETTER_AUTH_SECRET); rotation keeps
// old digests readable without rewriting rows.
const DIGEST_PREFIX_V2 = "st2_";
const SESSION_DIGEST_DOMAIN_V2 = "session:v2";

function sessionPeppers(): string[] {
  const current = env.SESSION_TOKEN_PEPPER ?? env.BETTER_AUTH_SECRET;
  const previous = env.SESSION_TOKEN_PEPPER
    ? env.SESSION_TOKEN_PEPPER_PREVIOUS
    : undefined;
  return [...new Set([current, ...(previous ? [previous] : [])])];
}

/** Current-pepper digest (`st2_` prefix); the only form written. */
function sessionDigestV2(token: string): string {
  const pepper = sessionPeppers()[0] as string;
  return (
    DIGEST_PREFIX_V2 +
    createHmac("sha256", `${SESSION_DIGEST_DOMAIN_V2}:${pepper}`)
      .update(token)
      .digest("hex")
  );
}

/** All lookup digests for a raw token (one per pepper in the ring), deduped. */
function sessionDigests(token: string): string[] {
  return [
    ...new Set(
      sessionPeppers().map(
        (pepper) =>
          DIGEST_PREFIX_V2 +
          createHmac("sha256", `${SESSION_DIGEST_DOMAIN_V2}:${pepper}`)
            .update(token)
            .digest("hex"),
      ),
    ),
  ];
}

type Where = {
  field?: string | undefined;
  value?: unknown;
  operator?: string | undefined;
  connector?: string | undefined;
};

type AdapterCall = Record<string, unknown> & {
  where?: Where[] | undefined;
  data?: unknown;
  update?: unknown;
};

type TokenLookup = {
  where: Where[] | undefined;
  rawByDigest: Map<string, string>;
};

/** Digest the token predicate and map each digest back to its raw token. */
function digestTokenWhere(where: Where[] | undefined): TokenLookup {
  const rawByDigest = new Map<string, string>();
  if (!where) return { where, rawByDigest };

  const digestAll = (raw: string): string[] => {
    const values = sessionDigests(raw);
    for (const value of values) rawByDigest.set(value, raw);
    return values;
  };

  return {
    rawByDigest,
    where: where.map((w) => {
      if (w.field !== "token") return w;
      if (typeof w.value === "string") {
        // Expand single-token equality to the full digest ring (IN list).
        // The adapter only emits `IN (...)` when `operator` is set; without
        // it an array value is bound to `token = $1`, which matches nothing.
        return { ...w, operator: "in", value: digestAll(w.value) };
      }
      if (Array.isArray(w.value)) {
        return {
          ...w,
          operator: "in",
          value: [
            ...new Set(
              w.value.flatMap((v) =>
                typeof v === "string" ? digestAll(v) : [],
              ),
            ),
          ],
        };
      }
      return w;
    }),
  };
}

/** Replace a row's stored token (digest) with the raw token it was looked up by. */
function projectRawToken<T>(row: T, rawByDigest: Map<string, string>): T {
  if (!row || typeof row !== "object" || rawByDigest.size === 0) return row;
  const token = (row as { token?: unknown }).token;
  if (typeof token !== "string") return row;
  const raw = rawByDigest.get(token);
  if (raw === undefined) return row;
  return { ...(row as Record<string, unknown>), token: raw } as T;
}

function projectRows<T>(rows: T, rawByDigest: Map<string, string>): T {
  if (Array.isArray(rows)) {
    const list: unknown[] = rows;
    return list.map((row) => projectRawToken(row, rawByDigest)) as T;
  }
  return projectRawToken(rows, rawByDigest);
}

function digestSessionData(value: unknown): unknown {
  if (!value || typeof value !== "object") return value;
  const record = value as Record<string, unknown>;
  if (typeof record["token"] !== "string") return value;
  return { ...record, token: sessionDigestV2(record["token"]) };
}

type AnyAdapter = {
  id?: unknown;
  create?: ((call: AdapterCall) => Promise<unknown>) | undefined;
  findOne?: ((call: AdapterCall) => Promise<unknown>) | undefined;
  findMany?: ((call: AdapterCall) => Promise<unknown>) | undefined;
  update?: ((call: AdapterCall) => Promise<unknown>) | undefined;
  updateMany?: ((call: AdapterCall) => Promise<unknown>) | undefined;
  delete?: ((call: AdapterCall) => Promise<unknown>) | undefined;
  deleteMany?: ((call: AdapterCall) => Promise<unknown>) | undefined;
  count?: ((call: AdapterCall) => Promise<unknown>) | undefined;
  consumeOne?: ((call: AdapterCall) => Promise<unknown>) | undefined;
  incrementOne?: ((call: AdapterCall) => Promise<unknown>) | undefined;
  transaction?:
    false | ((cb: (tx: AnyAdapter) => Promise<unknown>) => unknown) | undefined;
};

const REQUIRED_ADAPTER_METHODS = [
  "create",
  "findOne",
  "findMany",
  "count",
  "update",
  "updateMany",
  "delete",
  "deleteMany",
  "consumeOne",
  "incrementOne",
  "transaction",
] as const;

/** Fail loud at boot if the adapter surface drifts: an unpatched method
 * would store session tokens raw. Checked on the outer (factory) adapter;
 * transaction adapters are patched best-effort per method. */
function assertAdapterSurface(adapter: AnyAdapter): void {
  const missing = REQUIRED_ADAPTER_METHODS.filter(
    (method) => typeof adapter[method] !== "function",
  );
  if (typeof adapter.id !== "string" || missing.length > 0) {
    throw new Error(
      `hashSessionTokens: adapter surface incomplete (missing: ${missing.join(", ") || "id"}); refusing to run unpatched`,
    );
  }
}

/** Store a digest; project the raw token back on create/read/update for the cookie. */
function patchAdapter(adapter: AnyAdapter): AnyAdapter {
  const patched: AnyAdapter = { ...adapter };
  const isSession = (model: unknown) => model === "session";

  if (adapter.create) {
    const original = adapter.create.bind(adapter);
    patched.create = async (call) => {
      if (!isSession(call["model"])) return original(call);
      const raw = (call.data as { token?: unknown } | undefined)?.token;
      const created = await original({
        ...call,
        data: digestSessionData(call.data),
      });
      if (typeof raw !== "string") return created;
      return projectRawToken(created, new Map([[sessionDigestV2(raw), raw]]));
    };
  }

  if (adapter.findOne) {
    const original = adapter.findOne.bind(adapter);
    patched.findOne = async (call) => {
      if (!isSession(call["model"])) return original(call);
      const { where, rawByDigest } = digestTokenWhere(call.where);
      return projectRawToken(await original({ ...call, where }), rawByDigest);
    };
  }

  if (adapter.findMany) {
    const original = adapter.findMany.bind(adapter);
    patched.findMany = async (call) => {
      if (!isSession(call["model"])) return original(call);
      const { where, rawByDigest } = digestTokenWhere(call.where);
      return projectRows(await original({ ...call, where }), rawByDigest);
    };
  }

  for (const fn of ["update", "updateMany"] as const) {
    const original = adapter[fn]?.bind(adapter);
    if (!original) continue;
    patched[fn] = async (call) => {
      if (!isSession(call["model"])) return original(call);
      const lookup = digestTokenWhere(call.where);
      const nextToken = (call.update as { token?: unknown } | undefined)?.token;
      if (typeof nextToken === "string") {
        lookup.rawByDigest.set(sessionDigestV2(nextToken), nextToken);
      }
      return projectRows(
        await original({
          ...call,
          where: lookup.where,
          update: digestSessionData(call.update),
        }),
        lookup.rawByDigest,
      );
    };
  }

  for (const fn of ["delete", "deleteMany", "count"] as const) {
    const original = adapter[fn]?.bind(adapter);
    if (!original) continue;
    patched[fn] = (call) =>
      original(
        isSession(call["model"])
          ? { ...call, where: digestTokenWhere(call.where).where }
          : call,
      );
  }

  if (adapter.consumeOne) {
    const original = adapter.consumeOne.bind(adapter);
    patched.consumeOne = async (call) => {
      if (!isSession(call["model"])) return original(call);
      const { where, rawByDigest } = digestTokenWhere(call.where);
      return projectRawToken(await original({ ...call, where }), rawByDigest);
    };
  }

  if (adapter.incrementOne) {
    const original = adapter.incrementOne.bind(adapter);
    patched.incrementOne = async (call) => {
      if (!isSession(call["model"])) return original(call);
      const { where, rawByDigest } = digestTokenWhere(call.where);
      return projectRawToken(
        await original({
          ...call,
          where,
          set: digestSessionData(call["set"]),
        }),
        rawByDigest,
      );
    };
  }

  if (typeof adapter.transaction === "function") {
    const transaction = adapter.transaction.bind(adapter);
    patched.transaction = (cb) =>
      transaction((tx: AnyAdapter) => cb(patchAdapter(tx)));
  }
  return patched;
}

/** Store a digest at rest; project the raw token on read/write. */
export function hashSessionTokens<F extends (options: never) => DBAdapter>(
  factory: F,
): F {
  // A Proxy keeps F's exact type: every call is validated and patched below,
  // so no assertion on the factory type is needed.
  return new Proxy(factory, {
    apply(target, _thisArg, args: Parameters<F>) {
      const adapter = target(args[0]) as AnyAdapter;
      assertAdapterSurface(adapter);
      return patchAdapter(adapter);
    },
  });
}
