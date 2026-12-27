"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLingui } from "@lingui/react/macro";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@hvelv/ui/components/button";

import {
  authErrorMessage,
  AuthSplitLayout,
  discardResetSession,
  markResetFlowDone,
  PasswordInputField,
  PasswordRequirementsRow,
  postResetRedirects,
  resetPasswordSchema,
  signOut,
  useResetFlowGuard,
  useResetSession,
  type ResetValues,
} from "@/features/auth";
import { completePasswordReset } from "@/lib/actions/passwordReset";

export function ResetPasswordClient() {
  const { t, i18n } = useLingui();
  const searchParams = useSearchParams();
  const query = searchParams.toString();

  const [failedQuery, setFailedQuery] = useState<string | null>(null);
  const resetMeta = useResetSession(query, "reset");
  const hasResetToken = resetMeta?.hasToken === true && failedQuery !== query;

  const { logInHref, successRedirectHref } = useMemo(
    () => postResetRedirects(resetMeta?.afterPasswordReset),
    [resetMeta?.afterPasswordReset],
  );

  useResetFlowGuard({
    page: "reset",
    logInHref,
    resetPasswordHref: null,
  });

  const passwordSchema = useMemo(
    () =>
      resetPasswordSchema({
        min: t`Password must be at least 8 characters`,
        max: t`Password must be at most 128 characters`,
        requirements: t`Password must meet all requirements below`,
        confirmRequired: t`Confirm your password`,
        mismatch: t`Passwords do not match`,
      }),
    [t],
  );

  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetValues>({
    resolver: zodResolver(passwordSchema),
    mode: "onSubmit",
  });

  const passwordValue = useWatch({ control, name: "password" });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const onSubmit = useCallback(
    async (data: ResetValues) => {
      if (!hasResetToken) {
        return;
      }

      setIsSubmitting(true);
      try {
        const result = await completePasswordReset({
          newPassword: data.password,
        });
        if (!result.success) {
          if (result.code === "invalid_reset_token") {
            await discardResetSession();
            setFailedQuery(query);
          }
          toast.error(result.error);
          return;
        }

        markResetFlowDone();
        toast.success(t`Password updated. Sign in with your new password.`);
        try {
          await signOut();
        } catch {
          // Reset already revoked sessions server-side; a failed signOut must not block the redirect.
        }
        window.location.replace(successRedirectHref);
      } catch (err) {
        toast.error(authErrorMessage(err, i18n));
      } finally {
        setIsSubmitting(false);
      }
    },
    [hasResetToken, i18n, query, successRedirectHref, t],
  );

  return (
    <AuthSplitLayout>
      <div className="mx-auto w-full max-w-sm space-y-6">
        <h1 className="text-center text-xl">{t`Choose a new password`}</h1>
        {!hasResetToken && resetMeta !== null ? (
          <p className="text-destructive text-center text-sm font-medium">
            {t`This reset link is invalid or expired.`}{" "}
            <Link href={logInHref} className="underline">
              {t`Request a new one`}
            </Link>
          </p>
        ) : hasResetToken ? (
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-4"
            noValidate
          >
            <div className="space-y-2">
              <PasswordInputField
                id="password"
                placeholder={t`New password`}
                disabled={isSubmitting}
                autoComplete="new-password"
                className={`h-11 w-full rounded-md ${
                  errors.password
                    ? "border-destructive focus:border-destructive"
                    : ""
                }`}
                autoFocus
                {...register("password")}
              />
              {errors.password ? (
                <p className="text-destructive text-sm">
                  {errors.password.message}
                </p>
              ) : null}
              <PasswordRequirementsRow password={passwordValue} />
            </div>
            <div className="space-y-2">
              <PasswordInputField
                id="confirmPassword"
                placeholder={t`Confirm new password`}
                disabled={isSubmitting}
                autoComplete="new-password"
                className={`h-11 w-full rounded-md ${
                  errors.confirmPassword
                    ? "border-destructive focus:border-destructive"
                    : ""
                }`}
                {...register("confirmPassword")}
              />
              {errors.confirmPassword ? (
                <p className="text-destructive text-sm">
                  {errors.confirmPassword.message}
                </p>
              ) : null}
            </div>
            <Button
              type="submit"
              className="w-full cursor-pointer rounded-md"
              size="xl"
              loading={isSubmitting}
              disabled={isSubmitting}
              text={t`Update password`}
            />
          </form>
        ) : null}
      </div>
    </AuthSplitLayout>
  );
}
