"use client";

import { isAccessError, toRequestError } from "@/lib/api/clientErrors";
import { defined } from "@/lib/defined";
import { orgFetch } from "@/lib/fetcher";
import {
  captureCacheStamp,
  isCacheStampCurrent,
  type CacheStamp,
} from "@/lib/indexeddb/scope";
import { invalidateOrgUrls, setKeysData } from "@/lib/query/invalidation";

import { CatalogBroadcastChannel } from "./CatalogBroadcastChannel";
import type { CatalogIdbCache } from "./CatalogIdbCache";
import { normalizeEtag } from "./etag";

export interface OrgCatalogListBase {
  etag: string | null;
  localRevision?: number | undefined;
  lastSyncedAt?: number | null | undefined;
}
export interface OrgCatalogStoreOptions<
  TList extends OrgCatalogListBase,
  TMessage extends {
    orgSlug: string;
  },
  TPayload,
> {
  name: string;
  channelName: string;
  buildKey: (orgSlug: string, organizationId?: string) => string;
  idb: CatalogIdbCache<TPayload>;
  toList: (payload: TPayload, etag: string | null) => TList;
  toPayload: (list: TList) => TPayload;
  applyMessage: (current: TList | undefined, message: TMessage) => TList;
  parseResponse: (
    json: unknown,
  ) => Omit<TList, "etag" | "localRevision" | "lastSyncedAt">;
}
const RECONCILE_MS = 50;
const REMOTE_RECONCILE_MS = 800;
export class OrgCatalogStore<
  TList extends OrgCatalogListBase,
  TMessage extends {
    orgSlug: string;
  },
  TPayload,
> {
  private readonly broadcast: CatalogBroadcastChannel<TMessage>;
  private readonly etagByOrg = new Map<string, string | null>();
  private readonly persistedRevisionByOrg = new Map<string, number>();
  private readonly organizationIdBySlug = new Map<string, string>();
  private readonly reconcileTimers = new Map<
    string,
    ReturnType<typeof setTimeout>
  >();
  private readonly writeChainByOrg = new Map<string, Promise<unknown>>();
  private remoteUnsub: (() => void) | null = null;
  private remoteRefs = 0;
  private readonly config: OrgCatalogStoreOptions<TList, TMessage, TPayload>;
  constructor(config: OrgCatalogStoreOptions<TList, TMessage, TPayload>) {
    this.config = config;
    this.broadcast = new CatalogBroadcastChannel<TMessage>(config.channelName);
  }
  buildKey(orgSlug: string, organizationId?: string): string {
    return this.config.buildKey(orgSlug, organizationId);
  }
  resolveKey(orgSlug: string, organizationId?: string): string {
    const resolvedOrgId =
      organizationId?.trim() || this.organizationIdBySlug.get(orgSlug);
    return this.buildKey(orgSlug, resolvedOrgId);
  }
  get name(): string {
    return this.config.name;
  }
  rememberOrganizationId(orgSlug: string, organizationId?: string): void {
    const id = organizationId?.trim();
    if (orgSlug && id) this.organizationIdBySlug.set(orgSlug, id);
  }
  private resolveOrganizationId(
    orgSlug: string,
    organizationId?: string,
  ): string | undefined {
    const id = organizationId?.trim() || this.organizationIdBySlug.get(orgSlug);
    if (orgSlug && id) this.organizationIdBySlug.set(orgSlug, id);
    return id;
  }
  private catalogKeys(orgSlug: string, organizationId?: string): string[] {
    const id = this.resolveOrganizationId(orgSlug, organizationId);
    const primary = this.buildKey(orgSlug, id);
    const slugOnly = this.buildKey(orgSlug);
    return slugOnly === primary ? [primary] : [primary, slugOnly];
  }
  private catalogPath(orgSlug: string, organizationId?: string): string {
    const key = defined(this.catalogKeys(orgSlug, organizationId)[0]);
    return key.split("?")[0] ?? key;
  }
  /** Mutate this org's catalog RQ entries (dual key + slug sibling). */
  private async cacheMutate(
    orgSlug: string,
    data: unknown,
    opts: {
      revalidate?: boolean | undefined;
      organizationId?: string | undefined;
    },
  ): Promise<void> {
    const keys = this.catalogKeys(orgSlug, opts.organizationId);
    await setKeysData(keys, data as never);
    if (opts.revalidate !== false) {
      await invalidateOrgUrls(
        this.catalogPath(orgSlug, opts.organizationId),
        orgSlug,
      );
    }
  }
  /** Other tabs only - does not apply locally. */
  publish(message: TMessage): void {
    this.broadcast.publish(message);
  }
  /** Batch publish - peers apply once. */
  publishMany(messages: TMessage[]): void {
    this.broadcast.publishMany(messages);
  }
  /** Ref-counted cross-tab listener (one apply shared across mounts). */
  retainRemoteSync(): () => void {
    this.remoteRefs += 1;
    if (!this.remoteUnsub) {
      this.remoteUnsub = this.broadcast.subscribe((msg) => {
        if (Array.isArray(msg)) {
          void this.applyRemoteMessages(msg);
        } else {
          void this.applyRemoteMessage(msg);
        }
      });
    }
    return () => {
      this.remoteRefs = Math.max(0, this.remoteRefs - 1);
      if (this.remoteRefs === 0 && this.remoteUnsub) {
        this.remoteUnsub();
        this.remoteUnsub = null;
      }
    };
  }
  async getCached(
    orgSlug: string,
    organizationId?: string,
  ): Promise<TList | null> {
    const hit = await this.config.idb.get(
      defined(this.catalogKeys(orgSlug, organizationId)[0]),
      this.scopeFor(orgSlug, organizationId),
    );

    if (!hit) return null;
    if (!this.etagByOrg.has(orgSlug)) {
      this.etagByOrg.set(orgSlug, hit.etag);
    }
    return this.config.toList(hit.payload, hit.etag);
  }
  /** False when a newer local revision is already persisted (nothing written). */
  async setCached(
    orgSlug: string,
    list: TList,
    organizationId?: string,
  ): Promise<boolean> {
    const previous = this.writeChainByOrg.get(orgSlug) ?? Promise.resolve();
    const write = previous.then(async () => {
      const revision = list.localRevision ?? 0;
      if ((this.persistedRevisionByOrg.get(orgSlug) ?? -1) > revision) {
        return false;
      }
      this.persistedRevisionByOrg.set(orgSlug, revision);
      this.etagByOrg.set(orgSlug, list.etag);
      await this.config.idb.set(
        defined(this.catalogKeys(orgSlug, organizationId)[0]),
        this.scopeFor(orgSlug, organizationId),
        this.config.toPayload(list),
        list.etag,
      );
      return true;
    });
    const settled = write.then(
      () => undefined,
      () => undefined,
    );
    this.writeChainByOrg.set(orgSlug, settled);
    try {
      return await write;
    } finally {
      if (this.writeChainByOrg.get(orgSlug) === settled) {
        this.writeChainByOrg.delete(orgSlug);
      }
    }
  }
  /** Use the session-resolved org id; a slug is not proof of membership. */
  private scopeFor(
    orgSlug: string,
    organizationId?: string,
  ): { organizationId: string | undefined; organizationSlug: string } {
    return {
      organizationId: this.resolveOrganizationId(orgSlug, organizationId),
      organizationSlug: orgSlug,
    };
  }
  /** Conditional GET: 304 → cache, 200 → persist + ETag. */
  async fetchConditional(
    url: string,
    orgSlug: string,
    organizationId?: string,
    signal?: AbortSignal | null,
  ): Promise<TList> {
    const stamp = captureCacheStamp();
    let etag = this.etagByOrg.has(orgSlug)
      ? (this.etagByOrg.get(orgSlug) ?? null)
      : null;
    if (!this.etagByOrg.has(orgSlug)) {
      const cached = await this.getCached(orgSlug, organizationId);
      etag = cached?.etag ?? null;
    }
    const revision = this.persistedRevisionByOrg.get(orgSlug) ?? 0;
    const res = await orgFetch(url, {
      ...(etag ? { headers: { "If-None-Match": etag } } : {}),
      ...(signal ? { signal } : {}),
    });
    if (res.status === 304) {
      const cached = await this.getCached(orgSlug, organizationId);
      if (cached && !this.stampIsStale(stamp)) {
        this.etagByOrg.set(orgSlug, cached.etag);
        return cached;
      }
      return this.acceptResponse(
        orgSlug,
        await orgFetch(url, signal ? { signal } : {}),
        revision,
        organizationId,
        captureCacheStamp(),
      );
    }
    return this.acceptResponse(orgSlug, res, revision, organizationId, stamp);
  }

  private stampIsStale(stamp: CacheStamp): boolean {
    return !isCacheStampCurrent(stamp);
  }

  private async acceptResponse(
    orgSlug: string,
    res: Response,
    revision: number,
    organizationId: string | undefined,
    stamp: CacheStamp,
  ): Promise<TList> {
    if (!res.ok) {
      const error = await toRequestError(
        res,
        `Failed to fetch ${this.config.name}`,
      );
      if (isAccessError(error)) {
        await this.config.idb.drop(
          this.catalogPath(orgSlug),
          this.scopeFor(orgSlug, organizationId),
        );
        this.etagByOrg.delete(orgSlug);
      }
      throw error;
    }
    return this.persistFromResponse(
      orgSlug,
      res,
      revision,
      organizationId,
      stamp,
    );
  }
  private async persistFromResponse(
    orgSlug: string,
    res: Response,
    revision: number,
    organizationId: string | undefined,
    stamp: CacheStamp,
  ): Promise<TList> {
    if (this.stampIsStale(stamp)) {
      throw new Error(`Stale ${this.config.name} response discarded`);
    }
    const json: unknown = await res.json();
    const parsed = this.config.parseResponse(json);
    const headerEtag = normalizeEtag(res.headers.get("ETag"));
    const bodyEtag =
      json &&
      typeof json === "object" &&
      "etag" in json &&
      typeof json.etag === "string"
        ? normalizeEtag(
            (
              json as {
                etag: string;
              }
            ).etag,
          )
        : null;
    const list = {
      ...parsed,
      etag: headerEtag ?? bodyEtag,
      localRevision: revision,
      lastSyncedAt: Date.now(),
    } as TList;
    if (await this.setCached(orgSlug, list, organizationId)) return list;
    // A mutation landed while this fetch was in flight: its newer state wins.
    return (await this.getCached(orgSlug, organizationId)) ?? list;
  }
  /** Clear etag + bump localRevision. */
  private markStale(orgSlug: string, updated: TList, previous?: TList): TList {
    const base = Math.max(
      previous?.localRevision ?? 0,
      this.persistedRevisionByOrg.get(orgSlug) ?? 0,
    );
    return { ...updated, etag: null, localRevision: base + 1 };
  }
  async writeThrough(
    orgSlug: string,
    updater: (current: TList | undefined) => TList,
    broadcast?: TMessage,
    options?: {
      revalidate?: boolean | undefined;
      organizationId?: string | undefined;
    },
  ): Promise<TList> {
    let next: TList | undefined;
    const organizationId = options?.organizationId;
    await this.cacheMutate(
      orgSlug,
      (current: TList | undefined) => {
        next = this.markStale(orgSlug, updater(current), current);
        return next;
      },
      { revalidate: false, organizationId },
    );
    if (!next) {
      const cached = await this.getCached(orgSlug, organizationId);
      next = this.markStale(
        orgSlug,
        updater(cached ?? undefined),
        cached ?? undefined,
      );
      await this.cacheMutate(orgSlug, next, {
        revalidate: false,
        organizationId,
      });
    }
    await this.setCached(orgSlug, next, organizationId);
    if (broadcast) {
      this.broadcast.publish(broadcast);
    }
    if (options?.revalidate !== false) {
      this.scheduleReconcile(orgSlug, RECONCILE_MS, organizationId);
    }
    return next;
  }
  /** Soft-revalidate now (prefer scheduleReconcile). */
  revalidate(orgSlug: string, organizationId?: string): void {
    void invalidateOrgUrls(this.catalogPath(orgSlug, organizationId), orgSlug);
  }
  scheduleReconcile(
    orgSlug: string,
    delayMs: number = RECONCILE_MS,
    organizationId?: string,
  ): void {
    const existing = this.reconcileTimers.get(orgSlug);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      this.reconcileTimers.delete(orgSlug);
      this.revalidate(orgSlug, organizationId);
    }, delayMs);
    this.reconcileTimers.set(orgSlug, timer);
  }
  /** Drop all in-memory entries (identity reset). */
  evictAll(): void {
    for (const timer of this.reconcileTimers.values()) clearTimeout(timer);
    this.reconcileTimers.clear();
    this.etagByOrg.clear();
    this.persistedRevisionByOrg.clear();
    this.organizationIdBySlug.clear();
    this.writeChainByOrg.clear();
  }
  async applyRemoteMessage(message: TMessage): Promise<void> {
    await this.applyRemoteMessages([message]);
  }
  /** Apply a batch in one write per org; one delayed reconcile per org. */
  async applyRemoteMessages(messages: TMessage[]): Promise<void> {
    const byOrg = new Map<string, TMessage[]>();
    for (const message of messages) {
      const slug = message.orgSlug;
      if (typeof slug !== "string" || !slug) continue;
      const group = byOrg.get(slug) ?? [];
      group.push(message);
      byOrg.set(slug, group);
    }
    for (const [orgSlug, group] of byOrg) {
      await this.applyRemoteGroup(orgSlug, group);
    }
  }
  private async applyRemoteGroup(
    orgSlug: string,
    scoped: TMessage[],
  ): Promise<void> {
    let next: TList | undefined;
    await this.cacheMutate(
      orgSlug,
      (current: TList | undefined) => {
        let updated = current;
        for (const message of scoped) {
          updated = this.config.applyMessage(updated, message);
        }
        next = this.markStale(orgSlug, updated as TList, current);
        return next;
      },
      { revalidate: false },
    );
    if (!next) {
      const cached = await this.getCached(orgSlug);
      let updated = cached ?? undefined;
      for (const message of scoped) {
        updated = this.config.applyMessage(updated, message);
      }
      next = this.markStale(orgSlug, updated as TList, cached ?? undefined);
      await this.cacheMutate(orgSlug, next, { revalidate: false });
    }
    await this.setCached(orgSlug, next);
    this.scheduleReconcile(orgSlug, REMOTE_RECONCILE_MS);
  }
}
