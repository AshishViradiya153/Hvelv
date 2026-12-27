"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLingui } from "@lingui/react/macro";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@hvelv/ui/components/button";
import { ArrowLeftIcon } from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";

import {
  activeCooldownEmail,
  authErrorMessage,
  AuthSplitLayout,
  buildLogInUrl,
  createAuthEmailSchema,
  requestPasswordReset,
  safeReturnToParam,
  trustedResetVerifyUrl,
  useResetCooldown,
} from "@/features/auth";

type EmailValues = { email: string };

export function ForgotPasswordClient() {
  const { t, i18n } = useLingui();
  const searchParams = useSearchParams();
  const returnTo = safeReturnToParam(searchParams.get("returnTo")) ?? "";
  const [busy, setBusy] = useState(false);
  const storedEmail = useSyncExternalStore(
    () => () => {},
    () => activeCooldownEmail(),
    () => null,
  );
  const [sentEmailOverride, setSentEmailOverride] = useState<string | null>(
    null,
  );
  const sentEmail = sentEmailOverride ?? storedEmail;
  const setSentEmail = setSentEmailOverride;

  const [error, setError] = useState<string | null>(null);

  const emailMsgs = useMemo(
    () => ({
      emailRequired: t`Email is required.`,
      emailInvalid: t`Please enter a valid email address.`,
    }),
    [t],
  );

  const emailSchema = useMemo(
    () => createAuthEmailSchema(emailMsgs),
    [emailMsgs],
  );

  const logInHref = useMemo(
    () => buildLogInUrl({ returnTo: returnTo || undefined }),
    [returnTo],
  );

  const verifyUrl = useMemo(
    () =>
      trustedResetVerifyUrl({
        afterPasswordReset: returnTo || undefined,
      }),
    [returnTo],
  );

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<EmailValues>({
    resolver: zodResolver(emailSchema),
    mode: "onSubmit",
    ...(sentEmail ? { defaultValues: { email: sentEmail } } : {}),
  });

  // Cooldown follows the typed address: a different email may be sent at
  // once, only a repeat of the last one waits out the timer.
  const emailValue = watch("email").trim();
  const { canSend, cooldownLabel, recordSent } = useResetCooldown(
    emailValue || null,
  );

  const sendReset = useCallback(
    async (data: EmailValues) => {
      if (!canSend) {
        toast.message(
          t`Please wait ${cooldownLabel} before requesting another email.`,
        );
        return;
      }

      setBusy(true);
      setError(null);
      try {
        const { error: resetErr } = await requestPasswordReset({
          email: data.email,
          redirectTo: verifyUrl,
        });
        if (resetErr) {
          const message = authErrorMessage(resetErr, i18n);
          setError(message);
          toast.error(message);
        } else {
          recordSent(data.email);
          setSentEmail(data.email);
          toast.success(t`If an account exists, we sent reset instructions.`);
        }
      } catch (err) {
        const message = authErrorMessage(err, i18n);
        setError(message);
        toast.error(message);
      } finally {
        setBusy(false);
      }
    },
    [canSend, cooldownLabel, i18n, recordSent, setSentEmail, verifyUrl, t],
  );

  return (
    <AuthSplitLayout>
      <div className="mx-auto w-full max-w-sm space-y-6">
        <h1 className="text-center text-xl">{t`Reset your password`}</h1>
        {sentEmail && !canSend ? (
          <div className="space-y-1 text-center">
            <p className="text-muted-foreground text-sm">
              {t`Check your inbox for a link to reset your password. If you don't see it, check spam.`}
            </p>
            <p className="text-foreground text-sm font-medium">{sentEmail}</p>
            <p className="text-muted-foreground text-xs">
              {t`You can request another email in ${cooldownLabel}.`}
            </p>
          </div>
        ) : null}
        {error ? (
          <p className="text-destructive text-sm font-semibold">{error}</p>
        ) : null}
        <p className="text-muted-foreground text-center text-sm">
          {t`Enter the email for your account and we'll send you a reset link.`}
        </p>
        <form
          onSubmit={handleSubmit(sendReset)}
          className="space-y-4"
          noValidate
        >
          <Input
            id="email"
            type="email"
            placeholder={t`Enter your email address`}
            disabled={busy}
            autoComplete="username"
            className={`h-11 w-full rounded-md ${
              errors.email ? "border-destructive focus:border-destructive" : ""
            }`}
            autoFocus
            {...register("email")}
          />
          {errors.email ? (
            <p className="text-destructive text-sm">{errors.email.message}</p>
          ) : null}
          <Button
            type="submit"
            className="w-full cursor-pointer rounded-md"
            size="xl"
            loading={busy}
            disabled={!canSend || busy}
            text={t`Send reset link`}
          />
        </form>
        <div className="flex justify-center">
          <Button variant="link" className="cursor-pointer text-sm" asChild>
            <Link href={logInHref} className="inline-flex items-center gap-2">
              <ArrowLeftIcon size={16} />
              {t`Back to log in`}
            </Link>
          </Button>
        </div>
      </div>
    </AuthSplitLayout>
  );
}
