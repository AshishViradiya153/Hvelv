"use client";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { Button } from "@hvelv/ui/components/button";
import { Checkbox } from "@hvelv/ui/components/checkbox";
import { ArrowLeftIcon } from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";
import { Label } from "@hvelv/ui/components/label";
import { OtpInput } from "@hvelv/ui/components/otpInput";

import {
  authClient,
  authErrorCode,
  authErrorMessage,
  AuthSplitLayout,
  buildLogInUrl,
  getAbsoluteUrl,
  is2faSessionError,
  normalizeBackupCode,
  normalizeRecoveryCode,
  safeReturnToParam,
  TRUST_DEVICE_MAX_AGE_DAYS,
} from "@/features/auth";

type Mode = "totp" | "backup" | "recovery";

const INVALID_2FA_COOKIE = "INVALID_TWO_FACTOR_COOKIE";
const SESSION_EXPIRED = "SESSION_EXPIRED";

export function TwoFactorClient() {
  const { t, i18n } = useLingui();
  const searchParams = useSearchParams();
  const afterLogin = safeReturnToParam(searchParams.get("returnTo")) ?? "/";
  const [mode, setMode] = useState<Mode>("totp");
  const [totpCode, setTotpCode] = useState("");
  const [backupCode, setBackupCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [recovered, setRecovered] = useState(false);
  const [trustDevice, setTrustDevice] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);

  const finishLogin = useCallback(() => {
    window.location.assign(getAbsoluteUrl(afterLogin));
  }, [afterLogin]);

  const logInHref = buildLogInUrl({
    returnTo: afterLogin,
    email: true,
    pwd: true,
  });

  const goToLogin = useCallback(
    (code: string) => {
      window.location.href = buildLogInUrl({
        returnTo: afterLogin,
        email: true,
        pwd: true,
        error: code,
      });
    },
    [afterLogin],
  );

  const handleAuthError = useCallback(
    (err: unknown, fallbackCode: string): boolean => {
      if (is2faSessionError(err)) {
        goToLogin(authErrorCode(err, fallbackCode));
        return true;
      }
      const message = authErrorMessage(err, i18n);
      setError(message);
      toast.error(message);
      return false;
    },
    [goToLogin, i18n],
  );

  const verifyTotp = useCallback(
    async (code: string) => {
      if (busyRef.current || code.length !== 6) return;
      busyRef.current = true;
      setLoading(true);
      setError(null);
      try {
        const { error: authErr } = await authClient.twoFactor.verifyTotp({
          code,
          trustDevice,
        });
        if (authErr) {
          if (handleAuthError(authErr, INVALID_2FA_COOKIE)) {
            return;
          }
          setTotpCode("");
          return;
        }
        finishLogin();
      } catch (err) {
        if (handleAuthError(err, SESSION_EXPIRED)) {
          return;
        }
        setTotpCode("");
      } finally {
        busyRef.current = false;
        setLoading(false);
      }
    },
    [finishLogin, handleAuthError, trustDevice],
  );

  const verifyBackup = useCallback(async () => {
    const code = normalizeBackupCode(backupCode);
    if (!code || busyRef.current) return;
    busyRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const { error: authErr } = await authClient.twoFactor.verifyBackupCode({
        code,
        trustDevice,
      });
      if (authErr) {
        if (handleAuthError(authErr, INVALID_2FA_COOKIE)) {
          return;
        }
        setBackupCode("");
        return;
      }
      finishLogin();
    } catch (err) {
      if (handleAuthError(err, SESSION_EXPIRED)) {
        return;
      }
    } finally {
      busyRef.current = false;
      setLoading(false);
    }
  }, [backupCode, finishLogin, handleAuthError, trustDevice]);

  const verifyRecovery = useCallback(async () => {
    const code = normalizeRecoveryCode(recoveryCode);
    if (!code || busyRef.current) return;
    busyRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const { data, error: authErr } = await authClient.$fetch<{
        success: boolean;
      }>("/two-factor/recover", {
        method: "POST",
        body: { code },
        throw: false,
      });
      if (authErr) {
        if (handleAuthError(authErr, INVALID_2FA_COOKIE)) {
          return;
        }
        setRecoveryCode("");
        return;
      }
      if (data.success) {
        setRecovered(true);
        return;
      }
      setError(t`Invalid recovery code.`);
    } catch (err) {
      if (handleAuthError(err, SESSION_EXPIRED)) {
        return;
      }
      setRecoveryCode("");
    } finally {
      busyRef.current = false;
      setLoading(false);
    }
  }, [handleAuthError, recoveryCode, t]);

  if (recovered) {
    return (
      <AuthSplitLayout>
        <div className="mx-auto w-full max-w-sm space-y-6 text-center">
          <div className="space-y-2">
            <h1 className="text-xl font-semibold">
              <Trans>Authenticator reset</Trans>
            </h1>
            <p className="text-muted-foreground text-sm">
              <Trans>
                Two-factor authentication was removed from your account and
                every session was signed out. Sign in again, then set up
                two-factor authentication from your account security settings.
              </Trans>
            </p>
          </div>
          <Button
            type="button"
            className="w-full"
            onClick={() => {
              window.location.href = logInHref;
            }}
            text={t`Back to log in`}
          />
        </div>
      </AuthSplitLayout>
    );
  }

  return (
    <AuthSplitLayout>
      <div className="mx-auto w-full max-w-sm space-y-6">
        <div className="space-y-2 text-center">
          <h1 className="text-xl font-semibold">
            <Trans>Two-factor authentication(2FA)</Trans>
          </h1>
          <p className="text-muted-foreground text-sm">
            {mode === "totp" ? (
              <Trans>Enter your 6-digit authenticator code.</Trans>
            ) : mode === "backup" ? (
              <Trans>Enter one of your backup codes.</Trans>
            ) : (
              <Trans>
                Enter the recovery code from your organization admin. This
                removes your current authenticator and signs out every session.
              </Trans>
            )}
          </p>
        </div>

        {error ? (
          <p className="text-destructive text-center text-sm">{error}</p>
        ) : null}

        {mode === "totp" ? (
          <div className="flex flex-col items-center gap-4">
            <OtpInput
              value={totpCode}
              onChange={(value) => {
                setTotpCode(value);
                if (value.length === 6) void verifyTotp(value);
              }}
              disabled={loading}
              autoFocus
              error={error ?? undefined}
            />
            <Button
              type="button"
              className="w-full"
              disabled={loading || totpCode.length !== 6}
              loading={loading}
              onClick={() => void verifyTotp(totpCode)}
              text={t`Verify`}
              size="xl"
            />
          </div>
        ) : mode === "recovery" ? (
          <div className="space-y-3">
            <Label htmlFor="recovery-code">
              <Trans>Recovery code</Trans>
            </Label>
            <Input
              id="recovery-code"
              value={recoveryCode}
              onChange={(e) => setRecoveryCode(e.target.value)}
              disabled={loading}
              autoComplete="one-time-code"
              autoFocus
            />
            <Button
              type="button"
              className="w-full"
              disabled={loading || !recoveryCode.trim()}
              loading={loading}
              onClick={() => void verifyRecovery()}
              text={t`Reset authenticator`}
            />
          </div>
        ) : (
          <div className="space-y-3">
            <Label htmlFor="backup-code">
              <Trans>Backup code</Trans>
            </Label>
            <Input
              id="backup-code"
              value={backupCode}
              onChange={(e) => setBackupCode(e.target.value)}
              disabled={loading}
              autoComplete="one-time-code"
              autoFocus
            />
            <Button
              type="button"
              className="w-full"
              disabled={loading || !backupCode.trim()}
              loading={loading}
              onClick={() => void verifyBackup()}
              text={t`Verify`}
            />
          </div>
        )}

        {mode === "recovery" ? null : (
          <div className="flex items-center gap-2">
            <Checkbox
              id="trust-device"
              checked={trustDevice}
              onCheckedChange={(checked) => setTrustDevice(checked === true)}
              disabled={loading}
            />
            <Label htmlFor="trust-device" className="text-sm font-normal">
              <Plural
                value={TRUST_DEVICE_MAX_AGE_DAYS}
                one="Trust this device for # day"
                other="Trust this device for # days"
              />
            </Label>
          </div>
        )}

        <div className="flex flex-col justify-center gap-4 text-center">
          {mode === "totp" ? (
            <>
              <Button
                type="button"
                className="cursor-pointer text-sm"
                variant="link"
                disabled={loading}
                onClick={() => {
                  setMode("backup");
                  setError(null);
                  setTotpCode("");
                }}
                text={t`Use a backup code`}
              />
              <Button
                type="button"
                className="cursor-pointer text-sm"
                variant="link"
                disabled={loading}
                onClick={() => {
                  setMode("recovery");
                  setError(null);
                  setTotpCode("");
                }}
                text={t`Lost your authenticator? Use a recovery code`}
              />
            </>
          ) : (
            <Button
              type="button"
              className="cursor-pointer text-sm"
              disabled={loading}
              variant="link"
              onClick={() => {
                setMode("totp");
                setError(null);
                setBackupCode("");
                setRecoveryCode("");
              }}
              text={t`Use authenticator app`}
            />
          )}
          {mode === "backup" ? (
            <Button
              type="button"
              className="cursor-pointer text-sm"
              variant="link"
              disabled={loading}
              onClick={() => {
                setMode("recovery");
                setError(null);
                setBackupCode("");
              }}
              text={t`Lost your authenticator? Use a recovery code`}
            />
          ) : null}
          <Button variant="link" className="cursor-pointer text-sm" asChild>
            <Link href={logInHref} className="inline-flex items-center gap-2">
              <ArrowLeftIcon size={16} />
              <Trans>Back to log in</Trans>
            </Link>
          </Button>
        </div>
      </div>
    </AuthSplitLayout>
  );
}
