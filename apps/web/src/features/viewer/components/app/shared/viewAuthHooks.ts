"use client";

import { useCallback, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { normalizeEmail } from "@hvelv/shared/lib/recipientEmails";

import { isCollectSessionReady } from "@/features/viewer/shared/session/match.ts";
import { useLocalStorageQuery } from "@/hooks/query/useLocalStorage";
import type { LinkContext } from "@/lib/actions/linkData";

import {
  getInitialEmail,
  isEmailRequired,
  requiresAgreement,
} from "./viewAuthUtils";

const EMAIL_STORAGE_PREFIX = "Hvelv.email:";
/** How long a visitor's address is remembered for its link. */
const EMAIL_STORAGE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

type StoredEmail = { email: string; expiresAt: number };

/** The email belongs to the link, not the browser, so a shared device cannot carry it across links. */
export function useEmailStorage(linkId: string | undefined): {
  email: string;
  remember: (email: string) => void;
} {
  const key = linkId ? `${EMAIL_STORAGE_PREFIX}${linkId}` : null;
  const [stored, setStored] = useLocalStorageQuery<StoredEmail | null>(
    key ?? `${EMAIL_STORAGE_PREFIX}unset`,
    null,
  );

  const email = useMemo(() => {
    if (!stored) return "";
    if (Date.now() >= stored.expiresAt) return "";
    return stored.email.trim();
  }, [stored]);

  const remember = useCallback(
    (value: string) => {
      if (!key) return;
      const trimmed = value.trim();
      setStored(
        trimmed
          ? { email: trimmed, expiresAt: Date.now() + EMAIL_STORAGE_TTL_MS }
          : null,
      );
    },
    [key, setStored],
  );

  return { email, remember };
}

export function useEmailValidation(
  isEmailRequired: boolean,
  setEmailError: (error: string | null) => void,
) {
  const { t } = useLingui();

  return useCallback(
    (email: string): boolean => {
      if (!isEmailRequired) {
        setEmailError(null);
        return true;
      }

      const trimmedEmail = email.trim();

      if (!trimmedEmail) {
        setEmailError(t`Email is required.`);
        return false;
      }

      if (normalizeEmail(trimmedEmail) === null) {
        setEmailError(t`Please enter a valid email address.`);
        return false;
      }

      setEmailError(null);
      return true;
    },
    [isEmailRequired, setEmailError, t],
  );
}

export function useViewAuthConfig(
  link: LinkContext["link"],
  dataroomSession?: LinkContext["dataroomSession"],
  searchParamsEmail?: string,
  storedEmail?: string,
  collectSession?: LinkContext["collectSession"],
  userEmail?: string | null,
) {
  const viewerSession = collectSession ?? dataroomSession;
  const emailRequired = useMemo(() => isEmailRequired(link), [link]);
  const needsAgreement = useMemo(() => requiresAgreement(link), [link]);
  const hasValidSession = useMemo(() => {
    if (link?.linkType === "FILE_REQUEST_LINK") {
      return Boolean(
        collectSession?.hasValidSession &&
        isCollectSessionReady(collectSession),
      );
    }
    return Boolean(viewerSession?.hasValidSession);
  }, [link?.linkType, collectSession, viewerSession]);

  const initialEmail = useMemo(
    () =>
      getInitialEmail(viewerSession, searchParamsEmail, storedEmail, userEmail),
    [viewerSession, searchParamsEmail, storedEmail, userEmail],
  );

  return {
    emailRequired,
    needsAgreement,
    hasValidSession,
    initialEmail,
    agreementDocument: link?.agreementDocument ?? null,
  };
}
