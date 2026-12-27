import { canonicalEmail } from "@hvelv/shared/lib/recipientEmails";

const FLOW_KEY = "Hvelv:password-reset-stage:v1";
const FLOW_TTL_MS = 60 * 60 * 1000;

export type ResetFlowStage = "verify" | "reset" | "done";

interface FlowRecord {
  stage: ResetFlowStage;
  expiresAt: number;
}

function canUseSessionStorage(): boolean {
  return typeof window !== "undefined";
}

function readFlowRaw(): string | null {
  if (!canUseSessionStorage()) return null;
  try {
    return sessionStorage.getItem(FLOW_KEY);
  } catch {
    return null;
  }
}

export function readResetFlowStage(): ResetFlowStage | null {
  try {
    const raw = readFlowRaw();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Omit<FlowRecord, "stage"> & {
      stage: string;
    };
    if (
      parsed.stage !== "verify" &&
      parsed.stage !== "reset" &&
      parsed.stage !== "done"
    ) {
      clearResetFlowStage();
      return null;
    }
    if (typeof parsed.expiresAt !== "number" || Date.now() > parsed.expiresAt) {
      clearResetFlowStage();
      return null;
    }
    return parsed.stage;
  } catch {
    clearResetFlowStage();
    return null;
  }
}

export function setResetFlowStage(stage: ResetFlowStage): void {
  if (!canUseSessionStorage()) return;
  try {
    const record: FlowRecord = {
      stage,
      expiresAt: Date.now() + FLOW_TTL_MS,
    };
    sessionStorage.setItem(FLOW_KEY, JSON.stringify(record));
  } catch {
    /* private mode */
  }
}

export function clearResetFlowStage(): void {
  if (!canUseSessionStorage()) return;
  try {
    sessionStorage.removeItem(FLOW_KEY);
  } catch {
    /* private mode */
  }
}

/** Marks the flow complete so verify/reset pages cannot be revisited. */
export function markResetFlowDone(): void {
  setResetFlowStage("done");
}

const COOLDOWN_MS = 5 * 60 * 1000;
/** Bump `:vN` when the stored cooldown shape changes. */
const COOLDOWN_KEY = "Hvelv:password-reset-sent:v1";
const COOLDOWN_TICK_MS = 1000;

interface CooldownRecord {
  email: string;
  sentAt: number;
}

const cooldownListeners = new Set<() => void>();
let cooldownTickerId: number | null = null;

/** Stable snapshot for useSyncExternalStore. */
let cooldownSnapshot = { email: null as string | null, remainingMs: 0 };

function canUseLocalStorage(): boolean {
  return typeof window !== "undefined";
}

function readCooldownRaw(): string | null {
  if (!canUseLocalStorage()) return null;
  try {
    return localStorage.getItem(COOLDOWN_KEY);
  } catch {
    return null;
  }
}

function readCooldownStored(): CooldownRecord | null {
  try {
    const raw = readCooldownRaw();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CooldownRecord;
    if (typeof parsed.email !== "string" || typeof parsed.sentAt !== "number") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function remainingMs(record: CooldownRecord): number {
  return Math.max(0, COOLDOWN_MS - (Date.now() - record.sentAt));
}

function refreshCooldownSnapshot(): void {
  const stored = readCooldownStored();
  if (!stored) {
    cooldownSnapshot = { email: null, remainingMs: 0 };
    return;
  }

  cooldownSnapshot = {
    email: stored.email,
    remainingMs: remainingMs(stored),
  };
}

function notifyCooldownListeners(): void {
  refreshCooldownSnapshot();
  for (const listener of cooldownListeners) {
    listener();
  }
}

function startCooldownTicker(): void {
  if (cooldownTickerId !== null || !canUseLocalStorage()) return;
  cooldownTickerId = window.setInterval(
    notifyCooldownListeners,
    COOLDOWN_TICK_MS,
  );
}

function stopCooldownTicker(): void {
  if (cooldownTickerId === null) return;
  window.clearInterval(cooldownTickerId);
  cooldownTickerId = null;
}

export function subscribeResetCooldown(listener: () => void): () => void {
  if (!canUseLocalStorage()) {
    return () => {};
  }

  cooldownListeners.add(listener);
  startCooldownTicker();
  refreshCooldownSnapshot();
  listener();

  const onStorage = (event: StorageEvent) => {
    if (event.key === COOLDOWN_KEY) {
      notifyCooldownListeners();
    }
  };
  window.addEventListener("storage", onStorage);

  return () => {
    cooldownListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
    if (cooldownListeners.size === 0) stopCooldownTicker();
  };
}

export function recordResetSent(email: string): void {
  if (!canUseLocalStorage()) return;
  try {
    const record: CooldownRecord = {
      email: canonicalEmail(email),
      sentAt: Date.now(),
    };
    localStorage.setItem(COOLDOWN_KEY, JSON.stringify(record));
    notifyCooldownListeners();
  } catch {
    /* private mode */
  }
}

function cooldownRemainingMs(email: string): number {
  const normalized = canonicalEmail(email);
  if (cooldownSnapshot.email === normalized && cooldownListeners.size > 0) {
    return cooldownSnapshot.remainingMs;
  }

  const stored = readCooldownStored();
  if (!stored || stored.email !== normalized) {
    return 0;
  }
  return remainingMs(stored);
}

/** Cooldown snapshot for useSyncExternalStore getSnapshot. */
export function getResetCooldownSnapshot(email: string | null): number {
  if (!email) return 0;
  const normalized = canonicalEmail(email);
  if (cooldownSnapshot.email !== normalized) {
    const stored = readCooldownStored();
    if (!stored || stored.email !== normalized) return 0;
    refreshCooldownSnapshot();
  }
  return cooldownSnapshot.remainingMs;
}

/** Live countdown label, e.g. `4:32`. */
export function formatResetCooldown(remainingMs: number): string {
  if (remainingMs <= 0) return "";
  const totalSeconds = Math.ceil(remainingMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function activeCooldownEmail(): string | null {
  const stored = readCooldownStored();
  if (!stored) return null;
  return cooldownRemainingMs(stored.email) > 0 ? stored.email : null;
}
