"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useLingui } from "@lingui/react/macro";

import type { User } from "@hvelv/db/models";
import { parseOrganizationId } from "@hvelv/shared/lib/ids";

import {
  authClient,
  type Session,
} from "@/features/auth/shared/core/authClient.ts";
import { clearPendingEnrollment } from "@/features/auth/shared/two-factor/twoFactorEnrollment.ts";
import { clearOrgChrome } from "@/features/organization";
import { clearClientCaches } from "@/lib/query/client";
import { toError } from "@/lib/utils/async/toError";

type SessionCtx = {
  session: Session | null;
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  patchUser: (partial: Partial<User>) => void;
  signOut: () => Promise<void>;
  lastActiveOrganizationId: string | null;
};

type SessionSnap = {
  data?: Session | null | undefined;
  error?: unknown;
  isPending?: boolean | undefined;
  refetch?: (() => Promise<unknown>) | undefined;
};

const SessionContext = createContext<SessionCtx | undefined>(undefined);

const noop = () => () => {};

function useIsClient() {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}

function mergeUser(base: User, patch: Partial<User>): User {
  const next = Object.entries(patch).filter(
    ([k, v]) => base[k as keyof User] !== v,
  );
  if (next.length === 0) return base;
  return { ...base, ...Object.fromEntries(next) };
}

function sameSession(
  a: Session | null | undefined,
  b: Session | null | undefined,
): boolean {
  if (a === b) return true;
  if (a == null || b == null) return a === b;
  return JSON.stringify(a) === JSON.stringify(b);
}

/** The client returns either `{ data, error }` or the session directly. */
function sessionFromFetch(result: unknown): Session | null {
  if (
    result &&
    typeof result === "object" &&
    "data" in result &&
    "error" in result
  ) {
    const { data, error } = result as {
      data?: Session | null | undefined;
      error?: unknown;
    };
    if (error) throw toError(error);
    return data ?? null;
  }
  const session = result as Session | null | undefined;
  if (!session || typeof session !== "object") return null;
  const rawUser: unknown = (session as { user?: unknown }).user;
  if (
    typeof rawUser !== "object" ||
    rawUser === null ||
    !("id" in rawUser) ||
    typeof rawUser.id !== "string"
  ) {
    return null;
  }
  return session;
}

/** Only mount without a server seed: nanostores' onMount would otherwise refetch `/get-session`. */
function SessionBridge({ onSnap }: { onSnap: (s: SessionSnap) => void }) {
  const q = authClient.useSession();

  useLayoutEffect(() => {
    onSnap({
      data: q.data,
      error: q.error,
      isPending: q.isPending,
      refetch: q.refetch,
    });
  }, [onSnap, q.data, q.error, q.isPending, q.refetch]);

  return null;
}

export function SessionProvider({
  children,
  initialSession,
}: {
  children: ReactNode;
  initialSession?: Session | null | undefined;
}) {
  const { t } = useLingui();
  const isClient = useIsClient();
  const [snap, setSnap] = useState<SessionSnap>({
    data: undefined,
    error: null,
    isPending: true,
    // No bridge on a server-seeded page, so there is no atom refetch yet.
    refetch: undefined,
  });
  const [serverSeed, setServerSeedState] = useState<Session | null | undefined>(
    initialSession !== undefined ? initialSession : undefined,
  );

  // A server refresh can change the seed while this client tree stays mounted.
  // Render-adjust (sanctioned pattern, cf. userPatch below): a fresh seed
  // outranks any fetched snapshot, so stale snap.data must not survive it.
  const [prevInitialSession, setPrevInitialSession] = useState(initialSession);
  if (!sameSession(prevInitialSession, initialSession)) {
    setPrevInitialSession(initialSession);
    if (
      initialSession !== undefined &&
      !sameSession(serverSeed, initialSession)
    ) {
      setServerSeedState(initialSession);
      setSnap((snapPrev) =>
        snapPrev.data === undefined
          ? snapPrev
          : { ...snapPrev, data: undefined, error: null },
      );
    }
  }

  useLayoutEffect(() => {
    if (initialSession === undefined) return;
    // Hydrate before any useSession() mount. The bridge is skipped when seeded,
    // so this cannot trigger the onMount /get-session fetch.
    authClient.hydrateSession(initialSession);
  }, [initialSession]);

  const bridgeRefetch = snap.refetch;
  const fetchSessionSnapshot = useCallback(async () => {
    if (bridgeRefetch) {
      await bridgeRefetch();
      const atom = authClient.$store.atoms["session"]?.["get"]?.() as
        SessionSnap | undefined;
      if (atom) {
        setSnap({
          data: atom.data,
          error: atom.error,
          isPending: atom.isPending,
          refetch: atom.refetch,
        });
      }
      return;
    }
    // Server-seeded pages have no bridge: fetch explicitly and keep the snapshot
    // in sync so refetch()/sign-out still work without mounting useSession().
    try {
      const result = await authClient.getSession();
      setSnap({
        data: sessionFromFetch(result),
        error: null,
        isPending: false,
        refetch: undefined,
      });
    } catch (error) {
      setSnap((prev) => ({ ...prev, error, isPending: false }));
    }
  }, [bridgeRefetch]);

  useEffect(() => {
    // With a bridge mounted, Better Auth's own session manager handles signals.
    if (serverSeed === undefined) return;
    const signal = authClient.$store.atoms["$sessionSignal"];
    if (!signal) return;
    return signal.listen(() => {
      void fetchSessionSnapshot();
    });
  }, [serverSeed, fetchSessionSnapshot]);

  const raw = snap.data;

  const fetching = snap.isPending ?? false;

  const current = useMemo(() => {
    if (raw !== undefined) return raw ?? null;
    if (serverSeed !== undefined) return serverSeed;
    return null;
  }, [raw, serverSeed]);

  const [userPatch, setUserPatch] = useState<Partial<User>>({});
  const sessionUser = current?.user;
  const baseUser = useMemo<User | null>(() => {
    if (!sessionUser) return null;
    return {
      id: sessionUser.id,
      name: sessionUser.name,
      email: sessionUser.email,
      emailVerified: sessionUser.emailVerified,
      image: sessionUser.image ?? null,
      createdAt: sessionUser.createdAt,
      updatedAt: sessionUser.updatedAt,
      lastActiveOrganizationId: sessionUser.lastActiveOrganizationId ?? null,
      twoFactorEnabled:
        "twoFactorEnabled" in sessionUser
          ? (sessionUser.twoFactorEnabled ?? null)
          : null,
      machineOrganizationId: null,
    };
  }, [sessionUser]);
  const userId = baseUser?.id;

  const [patchUserId, setPatchUserId] = useState(userId);
  if (userId !== patchUserId) {
    if (patchUserId) clearPendingEnrollment(patchUserId);
    setPatchUserId(userId);
    if (Object.keys(userPatch).length > 0) setUserPatch({});
  }

  const user = useMemo(() => {
    if (!baseUser) return null;
    if (Object.keys(userPatch).length === 0) return baseUser;
    return mergeUser(baseUser, userPatch);
  }, [baseUser, userPatch]);

  const session = useMemo(() => {
    if (!current) return null;
    if (!user) return current;
    return { ...current, user };
  }, [current, user]);

  const patchUser = useCallback((partial: Partial<User>) => {
    setUserPatch((prev) => ({ ...prev, ...partial }));
  }, []);

  const isLoading = useMemo(() => {
    if (raw !== undefined) return false;
    if (serverSeed !== undefined) return false;
    if (!isClient) return true;
    return fetching;
  }, [raw, serverSeed, isClient, fetching]);

  const lastActiveOrganizationId = useMemo(
    () => current?.session.activeOrganizationId || null,
    [current?.session.activeOrganizationId],
  );

  const isAuthenticated = Boolean(user);

  const signOut = useMemo(
    () => async () => {
      const userId = baseUser?.id;
      setUserPatch({});
      clearOrgChrome(userId);
      if (userId) clearPendingEnrollment(userId);
      await clearClientCaches();
      await authClient.signOut();
      await fetchSessionSnapshot();
    },
    [fetchSessionSnapshot, baseUser?.id],
  );

  const refetch = useMemo(
    () => async () => {
      await fetchSessionSnapshot();
      setUserPatch({});
    },
    [fetchSessionSnapshot],
  );

  const value: SessionCtx = useMemo(
    () => ({
      session,
      user,
      isAuthenticated,
      isLoading,
      error: snap.error
        ? t`Failed to load session. Please refresh and try again.`
        : null,
      refetch,
      patchUser,
      signOut,
      lastActiveOrganizationId,
    }),
    [
      session,
      user,
      isAuthenticated,
      isLoading,
      snap.error,
      refetch,
      patchUser,
      signOut,
      lastActiveOrganizationId,
      t,
    ],
  );

  const handleSnap = useCallback((next: SessionSnap) => {
    setSnap(next);
  }, []);

  return (
    <SessionContext.Provider value={value}>
      {isClient && serverSeed === undefined ? (
        <SessionBridge onSnap={handleSnap} />
      ) : null}
      {children}
    </SessionContext.Provider>
  );
}

export function useSessionContext() {
  const ctx = useContext(SessionContext);
  if (ctx === undefined) {
    throw new Error("useSessionContext must be used within a SessionProvider");
  }
  return ctx;
}

export function useCurrentUser() {
  const { user, refetch, patchUser, isLoading, error } = useSessionContext();
  return { data: user, isLoading, error, refetch, patchUser };
}

export function useActiveOrganizationId() {
  const { session, lastActiveOrganizationId, isLoading } = useSessionContext();
  const rawOrganizationId =
    session?.session.activeOrganizationId || lastActiveOrganizationId || null;
  return {
    // Malformed session data degrades to "no active org", never a throw
    // during render.
    data: rawOrganizationId ? parseOrganizationId(rawOrganizationId) : null,
    error: null,
    isLoading,
  };
}
