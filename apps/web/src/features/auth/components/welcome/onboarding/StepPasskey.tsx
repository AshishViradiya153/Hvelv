"use client";

import { useCallback, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { Button } from "@hvelv/ui/components/button";
import { Fingerprint } from "@hvelv/ui/components/icons";
import { Spinner } from "@hvelv/ui/components/spinner";

import { usePasskeyRegister } from "@/features/auth/hooks/usePasskeyRegister";
import { usePasskeys } from "@/features/auth/hooks/usePasskeys";
import { useSessionContext } from "@/features/auth/hooks/useSessionContext";
import { resolvePasskeyRegister } from "@/features/auth/shared/passkeys/passkeyClientHelpers.ts";

import { useMessages } from "./hooks/useMessages";
import { StepHeader } from "./StepHeader";

interface StepPasskeyProps {
  onContinue: () => void;
}

export function StepPasskey({ onContinue }: StepPasskeyProps) {
  const messages = useMessages();
  const { i18n } = useLingui();
  const { user, isLoading } = useSessionContext();
  const { isLoading: isCheckingPasskeys, refetch: refreshPasskeys } =
    usePasskeys(user?.id);
  const { register, isRegistering } = usePasskeyRegister();

  const defaultName = useMemo(() => {
    const email = user?.email;
    if (!email) return messages.defaultPasskeyName;
    const localPart = email.split("@")[0];
    return localPart
      ? messages.passkeyName(localPart)
      : messages.defaultPasskeyName;
  }, [user?.email, messages]);

  const handleAddPasskey = useCallback(async () => {
    const result = await register(defaultName);
    const outcome = resolvePasskeyRegister(
      result,
      {
        badOrigin: messages.passkeyHttpsRequired,
        insecure: messages.passkeyHttpsRequired,
        unsupported: messages.passkeyNotSupported,
        fallback: messages.couldNotAddPasskey,
      },
      i18n,
    );
    if (outcome.status === "skipped") return;
    if (outcome.status === "error") {
      toast.error(outcome.message);
      return;
    }
    toast.success(messages.passkeyAdded);
    await refreshPasskeys();
    onContinue();
  }, [defaultName, i18n, messages, onContinue, refreshPasskeys, register]);

  const isResolving = isLoading || (user && isCheckingPasskeys);

  return (
    <div className="space-y-6">
      <StepHeader
        bare
        icon={
          <Fingerprint
            className="text-muted-foreground h-12 w-12"
            aria-hidden
          />
        }
        title={messages.passkeyStepTitle}
        description={messages.passkeyStepDescription}
      />

      {isResolving ? (
        <div className="flex h-8 items-center justify-center">
          <Spinner className="text-muted-foreground h-5 w-5" />
        </div>
      ) : !user ? (
        <div className="space-y-4 text-center">
          <p className="text-muted-foreground text-sm">
            {messages.signInRequiredPasskey}
          </p>
          <Button
            type="button"
            variant="ghost"
            onClick={onContinue}
            className="text-muted-foreground"
            text={messages.skipForNow}
          />
        </div>
      ) : (
        <div className="flex justify-center gap-3">
          <div>
            <Button
              type="button"
              loading={isRegistering}
              disabled={isRegistering}
              onClick={() => void handleAddPasskey()}
              text={
                isRegistering ? messages.addingPasskey : messages.addPasskey
              }
            />
          </div>
          <div>
            <Button
              type="button"
              variant="ghost"
              disabled={isRegistering}
              onClick={onContinue}
              className="text-muted-foreground"
              text={messages.skipForNow}
            />
          </div>
        </div>
      )}
    </div>
  );
}
