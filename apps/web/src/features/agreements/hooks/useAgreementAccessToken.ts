"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useMutation } from "@tanstack/react-query";
import { useDebounce } from "use-debounce";

import { VIEW_ASSET_MINT_INTERVAL_MS } from "@/lib/constants/viewerAsset";

export function agreementMintScope(input: {
  enabled: boolean;
  linkId: string | null;
  password: string | null;
  email: string;
}): string {
  return `${input.enabled}|${input.linkId ?? ""}|${input.password ?? ""}|${input.email}`;
}

export function shouldApplyAgreementMint(
  settledScope: string,
  requestedScope: string,
): boolean {
  return settledScope === requestedScope;
}

export function useAgreementAccessToken(opts: {
  linkId: string | null;
  enabled?: boolean | undefined;
  assetToken?: string | null | undefined;
  previewToken?: string | null | undefined;
  password?: string | null | undefined;
  email?: string | null | undefined;
}) {
  const {
    linkId,
    enabled = true,
    assetToken,
    previewToken,
    password,
    email,
  } = opts;
  const existing = assetToken || previewToken || null;

  const [minted, setMinted] = useState<string | null>(null);
  const inflightRef = useRef(false);
  const mintedScopeRef = useRef<string | null>(null);
  const [settledTick, setSettledTick] = useState(0);
  const [failedScope, setFailedScope] = useState<string | null>(null);

  const [debouncedPassword] = useDebounce(password ?? null, 400);

  const normalizedEmail = email?.trim().toLowerCase() || "";
  // Debounce the email too: minting per keystroke exhausts the rate limit.
  const [debouncedEmail] = useDebounce(normalizedEmail, 400);
  const mintScope = agreementMintScope({
    enabled,
    linkId,
    password: debouncedPassword,
    email: debouncedEmail,
  });
  const requestedScopeRef = useRef(mintScope);
  const prevMintScopeRef = useRef(mintScope);
  useLayoutEffect(() => {
    requestedScopeRef.current = mintScope;
    if (prevMintScopeRef.current !== mintScope) {
      prevMintScopeRef.current = mintScope;
      mintedScopeRef.current = null;
      inflightRef.current = false;
    }
  }, [mintScope]);
  const [prevMintScope, setPrevMintScope] = useState(mintScope);
  if (mintScope !== prevMintScope) {
    setPrevMintScope(mintScope);
    setMinted(null);
    setFailedScope(null);
  }

  const mutation = useMutation({
    mutationKey: ["agreement-access-token", linkId],
    mutationFn: async (): Promise<string> => {
      const res = await fetch(`/api/view/${linkId}/agreement/access-token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(debouncedPassword ? { password: debouncedPassword } : {}),
          ...(debouncedEmail ? { email: debouncedEmail } : {}),
        }),
      });
      if (!res.ok) throw new Error(`Mint failed (${res.status})`);
      const raw: unknown = await res.json().catch(() => null);
      const token =
        raw !== null &&
        typeof raw === "object" &&
        "assetToken" in raw &&
        typeof raw.assetToken === "string"
          ? raw.assetToken
          : undefined;
      if (!token) throw new Error("Agreement access token was not returned");
      return token;
    },
    retry: false,
  });

  const { mutate, reset, isPending, error } = mutation;

  useEffect(() => {
    if (!enabled || !linkId || existing) return;
    if (!previewToken && !debouncedEmail) return;
    if (inflightRef.current) return;
    if (mintedScopeRef.current === mintScope) return;
    inflightRef.current = true;
    mutate(undefined, {
      onSuccess: (token) => {
        if (!shouldApplyAgreementMint(mintScope, requestedScopeRef.current)) {
          return;
        }
        inflightRef.current = false;
        mintedScopeRef.current = mintScope;
        setSettledTick((tick) => tick + 1);
        if (token) setMinted(token);
      },
      onError: () => {
        if (!shouldApplyAgreementMint(mintScope, requestedScopeRef.current)) {
          return;
        }
        inflightRef.current = false;
        mintedScopeRef.current = mintScope;
        setFailedScope(mintScope);
        setSettledTick((tick) => tick + 1);
      },
    });
  }, [
    mintScope,
    enabled,
    linkId,
    existing,
    previewToken,
    debouncedEmail,
    settledTick,
    mutate,
  ]);

  // The agreement token lives 15 minutes; without a remint cadence a
  // reader who lingers on the agreement page ends up with a permanently
  // dead token for this scope (mirrors syncViewAssetCookie's interval).
  useEffect(() => {
    if (!minted || existing) return;
    const id = window.setInterval(() => {
      if (inflightRef.current) return;
      mintedScopeRef.current = null;
      setSettledTick((tick) => tick + 1);
    }, VIEW_ASSET_MINT_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [minted, existing]);

  const retry = useCallback(() => {
    mintedScopeRef.current = null;
    inflightRef.current = false;
    reset();
    setFailedScope(null);
    setSettledTick((tick) => tick + 1);
  }, [reset]);

  const { mutateAsync } = mutation;
  const remint = useCallback(async (): Promise<string> => {
    const scope = mintScope;
    const ownsInFlight = !inflightRef.current;
    if (ownsInFlight) inflightRef.current = true;
    try {
      const token = await mutateAsync();
      if (shouldApplyAgreementMint(scope, requestedScopeRef.current)) {
        mintedScopeRef.current = scope;
        setMinted(token);
        setFailedScope(null);
      }
      return token;
    } finally {
      if (ownsInFlight) inflightRef.current = false;
      setSettledTick((tick) => tick + 1);
    }
  }, [mutateAsync, mintScope]);

  const canMint = Boolean(
    enabled &&
    linkId &&
    !existing &&
    !minted &&
    (previewToken || debouncedEmail),
  );

  return {
    assetToken: assetToken ?? minted,
    previewToken: assetToken ? null : previewToken,
    ready: Boolean(existing || minted),
    isLoading: isPending || (canMint && failedScope !== mintScope),
    isWaitingForAccess: Boolean(
      enabled && linkId && !existing && !previewToken && !normalizedEmail,
    ),
    error: failedScope === mintScope ? error : null,
    retry,
    remint,
  };
}
