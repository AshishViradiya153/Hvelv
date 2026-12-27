"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { normalizeEmail } from "@hvelv/shared/lib/recipientEmails";

import type { LinkContext } from "@/lib/actions/linkData";

type Link = LinkContext["link"];

function createAgreementAcceptGuard() {
  let pending = false;
  return {
    get isPending() {
      return pending;
    },
    async run(task: () => Promise<void>): Promise<boolean> {
      if (pending) return false;
      pending = true;
      try {
        await task();
        return true;
      } finally {
        pending = false;
      }
    },
  };
}

export function useViewAuthPageAgreement({
  link,
  firstName,
  trimmedEmail,
  onTokenStale,
}: {
  link: Link;
  firstName: string;
  trimmedEmail: string;
  onTokenStale?: (() => Promise<unknown>) | undefined;
}) {
  const { t } = useLingui();
  const [acceptedIdentity, setAcceptedIdentity] = React.useState<string | null>(
    null,
  );
  const [isSidebarOpen, setIsSidebarOpen] = React.useState(false);
  // The guard is a ref (synchronous double-submit protection); mirror it in
  // state so the checkbox can render disabled while a request is in flight.
  const [isAgreementPending, setIsAgreementPending] = React.useState(false);
  // A replaced agreement version invalidates the stored acceptance: the
  // checkbox must clear and the reader must be asked to accept again.
  const [needsReaccept, setNeedsReaccept] = React.useState(false);
  const guardRef = React.useRef(createAgreementAcceptGuard());
  const identityRef = React.useRef({ firstName, trimmedEmail });
  React.useEffect(() => {
    identityRef.current = { firstName, trimmedEmail };
  }, [firstName, trimmedEmail, onTokenStale]);
  const identityKey = `${link?.id ?? ""}\u0000${firstName}\u0000${trimmedEmail}`;
  const isAgreementAccepted = acceptedIdentity === identityKey;

  const runAgreementTask = React.useCallback(
    async (task: () => Promise<void>) => {
      if (guardRef.current.isPending) return;
      setIsAgreementPending(true);
      try {
        await guardRef.current.run(task);
      } finally {
        setIsAgreementPending(false);
      }
    },
    [],
  );

  const handleAgreementChange = React.useCallback(
    async (checked: boolean) => {
      if (guardRef.current.isPending) return;
      if (!checked) {
        if (!link?.id) {
          setAcceptedIdentity(null);
          return;
        }
        await runAgreementTask(async () => {
          try {
            const response = await fetch(
              `/api/view/${link.id}/agreement/accept`,
              { method: "DELETE" },
            );
            if (!response.ok) {
              if (response.status === 401) void onTokenStale?.();
              toast.error(t`Couldn't record your agreement. Please try again.`);
              return;
            }
            setAcceptedIdentity(null);
            setNeedsReaccept(false);
          } catch {
            toast.error(t`Couldn't record your agreement. Please try again.`);
          }
        });
        return;
      }
      const name = firstName.trim();
      if (!name || normalizeEmail(trimmedEmail) === null) {
        toast.error(
          t`Please enter your name and a valid email address to accept the agreement.`,
        );
        return;
      }
      if (!link?.id) return;
      await runAgreementTask(async () => {
        try {
          const response = await fetch(
            `/api/view/${link.id}/agreement/accept`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ name, email: trimmedEmail }),
            },
          );
          if (!response.ok) {
            if (response.status === 401) void onTokenStale?.();
            toast.error(t`Couldn't record your agreement. Please try again.`);
            return;
          }
          if (
            identityRef.current.firstName === firstName &&
            identityRef.current.trimmedEmail === trimmedEmail
          ) {
            setAcceptedIdentity(identityKey);
            setNeedsReaccept(false);
          }
        } catch {
          toast.error(t`Couldn't record your agreement. Please try again.`);
        }
      });
    },
    [
      firstName,
      trimmedEmail,
      link?.id,
      identityKey,
      runAgreementTask,
      onTokenStale,
      t,
    ],
  );

  /** The submit gate rejected the stored acceptance (version replaced or
   * still processing): clear the checkbox and prompt a fresh accept. */
  const handleAgreementInvalidated = React.useCallback(() => {
    setAcceptedIdentity(null);
    setNeedsReaccept(true);
  }, []);

  const handleOpenSidebar = React.useCallback(() => {
    setIsSidebarOpen(true);
  }, []);

  return {
    isAgreementAccepted,
    isAgreementPending,
    needsReaccept,
    isSidebarOpen,
    setIsSidebarOpen,
    handleAgreementChange,
    handleAgreementInvalidated,
    handleOpenSidebar,
  };
}
