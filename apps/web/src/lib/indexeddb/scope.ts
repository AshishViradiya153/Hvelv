"use client";

let principalId: string | null = null;
let epoch = 0;

export type CacheStamp = { principal: string; epoch: number };

export function captureCacheStamp(): CacheStamp {
  return { principal: principalId ?? "", epoch };
}

export function currentPrincipal(): string | null {
  return principalId;
}

export function setCachePrincipal(id: string | null): void {
  if (principalId === id) return;
  principalId = id;
  epoch += 1;
}

export function invalidateCacheWrites(): void {
  epoch += 1;
}

export function cacheEpoch(): number {
  return epoch;
}

function isCacheEpochCurrent(stamped: number): boolean {
  return stamped === epoch;
}

export function isCacheStampCurrent(
  stamp: CacheStamp,
  principal: string | null = currentPrincipal(),
): boolean {
  return (
    isCacheEpochCurrent(stamp.epoch) && stamp.principal === (principal ?? "")
  );
}
