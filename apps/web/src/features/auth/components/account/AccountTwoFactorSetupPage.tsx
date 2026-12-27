"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import { Trans, useLingui } from "@lingui/react/macro";
import QRCode from "react-qr-code";
import { toast } from "sonner";

import { Button } from "@hvelv/ui/components/button";
import { OtpInput } from "@hvelv/ui/components/otpInput";

import { useCurrentUser } from "@/features/auth/hooks/useSessionContext";
import { authClient } from "@/features/auth/shared/core/authClient.ts";
import { authErrorMessage } from "@/features/auth/shared/messages/betterAuthMessages.ts";
import {
  clearPendingEnrollment,
  copyBackupCodes,
  downloadBackupCodes,
  peekPendingEnrollment,
  totpSecretFromUri,
  type Enrollment,
} from "@/features/auth/shared/two-factor/twoFactorEnrollment.ts";
import { INCOMPLETE_ENROLLMENT_CODES } from "@/features/auth/shared/two-factor/twoFactorPolicy.ts";
import {
  cancelIncompleteEnrollment,
  getIncompleteEnrollment,
} from "@/lib/actions/twoFactor";
import { accountRoutes } from "@/lib/utils/routes/accountRoutes";

import { AccountPageLayout } from "./AccountPageLayout";

type SetupPhase = "loading" | "ready" | "expired";

const SETUP_VERIFY_CODE_LENGTH = 6;

const subscribeNoop = () => () => {};

export function AccountTwoFactorSetupPage() {
  const { t, i18n } = useLingui();
  const router = useRouter();
  const { data: user, refetch: refetchUser } = useCurrentUser();
  const userId = user?.id;
  const handoff = useSyncExternalStore(
    subscribeNoop,
    () => (userId ? peekPendingEnrollment(userId) : null),
    () => null,
  );
  const [fetchState, setFetchState] = useState<{
    enrollment: Enrollment | null;
    phase: SetupPhase;
  }>({ enrollment: null, phase: "loading" });
  const enrollment = handoff ?? fetchState.enrollment;
  const phase = handoff ? "ready" : fetchState.phase;
  const [verifyCode, setVerifyCode] = useState("");
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const settledRef = useRef(false);
  const verifyBusyRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (handoff) return;

    const ac = new AbortController();
    void (async () => {
      let result: Awaited<ReturnType<typeof getIncompleteEnrollment>>;
      try {
        result = await getIncompleteEnrollment();
      } catch {
        if (!ac.signal.aborted && mountedRef.current)
          setFetchState({ enrollment: null, phase: "expired" });
        return;
      }
      if (ac.signal.aborted || !mountedRef.current || settledRef.current)
        return;
      if (!result.success) {
        if (result.code === INCOMPLETE_ENROLLMENT_CODES.alreadyEnabled) {
          settledRef.current = true;
          router.replace(accountRoutes.security);
          return;
        }
        setFetchState({ enrollment: null, phase: "expired" });
        return;
      }
      setFetchState({ enrollment: result.data, phase: "ready" });
    })();
    return () => ac.abort();
  }, [handoff, router]);

  const cancelEnrollment = useCallback(async () => {
    if (settledRef.current || verifyBusyRef.current || isCancelling) return;
    setIsCancelling(true);
    settledRef.current = true;
    try {
      await cancelIncompleteEnrollment();
    } finally {
      if (userId) clearPendingEnrollment(userId);
      if (mountedRef.current) setIsCancelling(false);
      router.replace(accountRoutes.security);
    }
  }, [isCancelling, router, userId]);

  const verifyEnrollment = useCallback(
    async (code: string) => {
      if (
        code.length !== SETUP_VERIFY_CODE_LENGTH ||
        verifyBusyRef.current ||
        settledRef.current ||
        isCancelling
      )
        return;
      verifyBusyRef.current = true;
      setIsVerifying(true);
      setVerifyError(null);
      try {
        const { error } = await authClient.twoFactor.verifyTotp({ code });
        if (error) {
          const message = authErrorMessage(error, i18n);
          toast.error(message);
          setVerifyError(message);
          setVerifyCode("");
          return;
        }
        settledRef.current = true;
        if (userId) clearPendingEnrollment(userId);
        toast.success(t`2FA enabled.`);
        await refetchUser();
        router.replace(accountRoutes.security);
      } finally {
        verifyBusyRef.current = false;
        if (mountedRef.current) setIsVerifying(false);
      }
    },
    [i18n, isCancelling, refetchUser, router, t, userId],
  );

  const handleVerifyCodeChange = useCallback(
    (value: string) => {
      setVerifyCode(value);
      setVerifyError(null);
      if (value.length === SETUP_VERIFY_CODE_LENGTH)
        void verifyEnrollment(value);
    },
    [verifyEnrollment],
  );

  const handleCopySetupKey = useCallback(async () => {
    if (!enrollment) return;
    const secret = totpSecretFromUri(enrollment.totpURI);
    if (!secret) {
      toast.error(t`Could not copy.`);
      return;
    }
    try {
      await navigator.clipboard.writeText(secret);
      toast.success(t`Setup key copied.`);
    } catch {
      toast.error(t`Could not copy setup key.`);
    }
  }, [enrollment, t]);

  const handleCopyBackupCodes = useCallback(
    async (codes: string[]) => {
      const ok = await copyBackupCodes(codes);
      if (ok) toast.success(t`Copied.`);
      else toast.error(t`Could not copy.`);
    },
    [t],
  );

  const handleBackToSecurity = useCallback(() => {
    settledRef.current = true;
    if (userId) clearPendingEnrollment(userId);
    router.replace(accountRoutes.security);
  }, [router, userId]);

  if (phase === "expired") {
    return (
      <AccountPageLayout
        title={t`Set up 2FA`}
        subtitle={t`This setup link is no longer valid.`}
        secondaryActions={
          <Button
            type="button"
            variant="outline"
            onClick={handleBackToSecurity}
            text={t`Back to security`}
          />
        }
      >
        <div className="flex max-w-md flex-col gap-4">
          <p className="text-muted-foreground text-sm leading-relaxed">
            <Trans>
              Your enrollment expired or was already completed. Start again from
              security settings to generate a fresh code.
            </Trans>
          </p>
          <div>
            <Button
              type="button"
              onClick={handleBackToSecurity}
              text={t`Back to security`}
            />
          </div>
        </div>
      </AccountPageLayout>
    );
  }

  if (phase !== "ready" || !enrollment) {
    return (
      <AccountPageLayout title={t`Set up 2FA`} subtitle={t`Loading…`}>
        <p className="text-muted-foreground text-sm">
          <Trans>Loading…</Trans>
        </p>
      </AccountPageLayout>
    );
  }

  return (
    <AccountPageLayout
      title={t`Set up two-factor authentication`}
      subtitle={t`Scan with your authenticator app.`}
      secondaryActions={
        <Button
          type="button"
          variant="outline"
          disabled={isVerifying || isCancelling}
          loading={isCancelling}
          onClick={() => void cancelEnrollment()}
          text={t`Cancel setup`}
        />
      }
    >
      <div className="flex max-w-md flex-col gap-8">
        <section className="flex flex-col gap-3">
          <div className="bg-background flex size-[169px] items-center justify-center rounded-md border p-4">
            <div className="size-[137px] [&_svg]:size-full">
              <QRCode value={enrollment.totpURI} size={137} />
            </div>
          </div>
          <p className="text-muted-foreground text-sm leading-relaxed">
            <Trans>Can{"'"}t scan?</Trans>{" "}
            <button
              type="button"
              className="text-muted-foreground hover:text-foreground underline"
              onClick={() => void handleCopySetupKey()}
            >
              <Trans>Copy setup key</Trans>
            </button>
          </p>
        </section>

        <section className="flex flex-col gap-3">
          <div className="space-y-1">
            <p className="text-sm font-medium">
              <Trans>Backup codes</Trans>
            </p>
            <p className="text-muted-foreground text-xs">
              <Trans>Save these. Each code works once.</Trans>
            </p>
          </div>
          <ul className="bg-muted/50 text-muted-foreground grid gap-1.5 rounded-md border p-3 font-mono text-xs sm:grid-cols-2">
            {enrollment.backupCodes.map((code, i) => (
              <li key={`${i}-${code}`}>{code}</li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleCopyBackupCodes(enrollment.backupCodes)}
              text={t`Copy codes`}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => downloadBackupCodes(enrollment.backupCodes)}
              text={t`Download`}
            />
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <p className="text-sm font-medium">
            <Trans>Enter authenticator code</Trans>
          </p>
          <OtpInput
            value={verifyCode}
            onChange={handleVerifyCodeChange}
            disabled={isVerifying || isCancelling}
            error={verifyError ?? undefined}
            autoFocus
          />
        </section>
      </div>
    </AccountPageLayout>
  );
}
