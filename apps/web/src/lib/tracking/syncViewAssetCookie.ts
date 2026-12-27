"use client";

import { stripUndefined } from "@hvelv/ui/lib/stripUndefined";

import { VIEW_ASSET_MINT_INTERVAL_MS } from "@/lib/constants/viewerAsset";

const synced = new Set<string>();

const SYNCED_MAX = 1000;

function rememberSynced(key: string): void {
  if (synced.size >= SYNCED_MAX) {
    const oldest = synced.values().next().value;
    if (oldest !== undefined) synced.delete(oldest);
  }
  synced.add(key);
}

type AssetTokenResponse = {
  assetToken?: string | undefined;
  versionChanged?: boolean | undefined;
  versionId?: string | null | undefined;
};

export type RemintedAssetToken = {
  token: string;
  versionChanged: boolean;
  versionId: string | null;
};

type AssetTokenListener = (token: string | null) => void;

type AssetTokenStore = {
  token: string | null;
  listeners: Set<AssetTokenListener>;
};

const tokenStores = new Map<string, AssetTokenStore>();

function storeFor(linkId: string): AssetTokenStore {
  const existing = tokenStores.get(linkId);
  if (existing) return existing;
  const created: AssetTokenStore = { token: null, listeners: new Set() };
  tokenStores.set(linkId, created);
  return created;
}

/** Current token for a link; shared by the viewer shell, downloads, etc. */
export function getAssetToken(linkId: string): string | null {
  return storeFor(linkId).token;
}

/** Seed or replace the shared token and notify every subscriber once. */
function setAssetToken(linkId: string, token: string | null): void {
  const store = storeFor(linkId);
  if (store.token === token) return;
  store.token = token;
  for (const listener of store.listeners) listener(token);
}

/** Subscribe to remints; the caller reads the current value itself. */
export function subscribeAssetToken(
  linkId: string,
  listener: AssetTokenListener,
): () => void {
  const store = storeFor(linkId);
  store.listeners.add(listener);
  return () => store.listeners.delete(listener);
}

/** POST /asset-token - returns a fresh token or null when the session is gone. */
export async function remintAssetToken(
  linkId: string,
  opts?: {
    assetToken?: string | null | undefined;
    documentId?: string | null | undefined;
    signal?: AbortSignal | undefined;
  },
): Promise<RemintedAssetToken | null> {
  if (!linkId) return null;

  try {
    const response = await fetch(
      `/api/view/${encodeURIComponent(linkId)}/asset-token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          ...(opts?.assetToken ? { assetToken: opts.assetToken } : {}),
          ...(opts?.documentId ? { documentId: opts.documentId } : {}),
        }),
        keepalive: true,
        ...(opts?.signal !== undefined ? { signal: opts.signal } : {}),
      },
    );
    if (!response.ok) return null;
    const data = (await response
      .json()
      .catch(() => null)) as AssetTokenResponse | null;
    const token = data?.assetToken?.trim();
    if (!token) return null;
    const result = {
      token,
      versionChanged: data?.versionChanged === true,
      versionId: data?.versionId ?? null,
    };
    setAssetToken(linkId, token);
    return result;
  } catch {
    return null;
  }
}

/** Persist SSR/API asset token as HttpOnly hv_at. */
export function syncViewAssetCookie(
  linkId: string | null | undefined,
  assetToken: string | null | undefined,
  documentId?: string | null,
): void {
  if (typeof window === "undefined") return;
  if (!linkId || !assetToken) return;
  const key = `${linkId}:${documentId ?? ""}:${assetToken}`;
  if (synced.has(key)) return;
  rememberSynced(key);
  if (!getAssetToken(linkId)) setAssetToken(linkId, assetToken);

  void remintAssetToken(linkId, { assetToken, documentId }).then((result) => {
    if (!result) synced.delete(key);
    else if (result.versionChanged)
      reloadForStaleView(result.versionId, `${linkId}:${documentId ?? ""}`);
  });
}

/** Restore invalidates an open payload; reload once per version transition
 * (keyed on last reloaded version, so A->B->A reloads on every leg). */
export function reloadForStaleView(
  versionId?: string | null,
  scope?: string | null | undefined,
): void {
  if (typeof window === "undefined") return;
  try {
    if (versionId) {
      // Scoped per link+document: one surface's reload must not suppress
      // another surface's stale-payload detection in the same tab.
      const key = scope
        ? `hvelv:view-reload-version:${scope}`
        : "hvelv:view-reload-version";
      if (window.sessionStorage.getItem(key) === versionId) return;
      window.sessionStorage.setItem(key, versionId);
    } else {
      const key = "hvelv:view-reload-at";
      const last = Number(window.sessionStorage.getItem(key) ?? 0);
      if (Date.now() - last < 10_000) return;
      window.sessionStorage.setItem(key, String(Date.now()));
    }
  } catch {
    // Storage may be blocked; reload guard is best-effort.
  }
  window.location.reload();
}

/** On 401 remint and retry with Bearer; surfaces the original 401 if remint fails. */
export async function fetchWithRemint(
  linkId: string,
  input: RequestInfo | URL,
  init?: Omit<RequestInit, "headers" | "signal"> & {
    headers?: HeadersInit | undefined;
    signal?: AbortSignal | null | undefined;
  },
  opts?: {
    assetToken?: string | null | undefined;
    documentId?: string | null | undefined;
  },
): Promise<Response> {
  const first = await fetch(input, {
    ...(init ? stripUndefined(init) : {}),
    credentials: init?.credentials ?? "same-origin",
  });
  if (first.status !== 401) return first;

  const staleVersion = first.headers.get("X-View-Asset-Version") === "stale";
  const result = await remintAssetToken(linkId, {
    assetToken: opts?.assetToken,
    documentId: opts?.documentId,
  });
  if (!result) return first;

  // Version moved: reload the payload instead of serving new-version
  // bytes under it. The original 401 surfaces to the caller meanwhile.
  if (staleVersion || result.versionChanged) {
    reloadForStaleView(result.versionId, `${linkId}:${opts?.documentId ?? ""}`);
    return first;
  }

  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${result.token}`);
  const retry = await fetch(input, {
    ...(init ? stripUndefined(init) : {}),
    credentials: init?.credentials ?? "same-origin",
    headers,
  });
  if (retry.status === 404 || retry.status === 401) {
    reloadForStaleView(result.versionId, `${linkId}:${opts?.documentId ?? ""}`);
  }
  return retry;
}

/** One interval and one token per link, no matter how many components mount. */
const REMINT_MIN_GAP_MS = 30_000;

type RemintController = {
  refs: number;
  stop: () => void;
  documentId: string | null;
};
const reminters = new Map<string, RemintController>();

export function startAssetRemint(
  linkId: string | null | undefined,
  documentId?: string | null,
): () => void {
  if (typeof window === "undefined" || !linkId) return () => {};

  let controller = reminters.get(linkId);
  if (!controller) {
    let lastRun = 0;
    const remint = () => {
      if (Date.now() - lastRun < REMINT_MIN_GAP_MS) return;
      lastRun = Date.now();
      void remintAssetToken(linkId, {
        documentId: controller?.documentId ?? null,
        assetToken: getAssetToken(linkId),
      }).then((result) => {
        if (result?.versionChanged)
          reloadForStaleView(result.versionId, `${linkId}:${documentId ?? ""}`);
      });
    };

    const id = window.setInterval(remint, VIEW_ASSET_MINT_INTERVAL_MS);
    // Frozen tabs stop timers entirely, so the interval alone can leave the
    // cookie expired. Re-mint on return.
    const onWake = () => {
      if (document.visibilityState === "visible") remint();
    };
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("focus", onWake);

    controller = {
      refs: 0,
      documentId: documentId ?? null,
      stop: () => {
        window.clearInterval(id);
        document.removeEventListener("visibilitychange", onWake);
        window.removeEventListener("focus", onWake);
      },
    };
    reminters.set(linkId, controller);
  }

  controller.documentId = documentId ?? null;
  controller.refs += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const active = reminters.get(linkId);
    if (!active) return;
    active.refs -= 1;
    if (active.refs <= 0) {
      active.stop();
      reminters.delete(linkId);
    }
  };
}
