"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { Trans, useLingui } from "@lingui/react/macro";
import { useForm } from "react-hook-form";

import { PUBLIC_PRIVACY_URL, PUBLIC_TERMS_URL } from "@hvelv/shared/lib/brand";
import { Badge } from "@hvelv/ui/components/badge";
import { Button } from "@hvelv/ui/components/button";
import {
  ArrowLeftIcon,
  DotIcon,
  Fingerprint,
  Mail,
  Users,
} from "@hvelv/ui/components/icons";
import { AppleIcon } from "@hvelv/ui/components/icons/AppleIcon";
import { GoogleIcon } from "@hvelv/ui/components/icons/GoogleIcon";
import { LinkedInIcon } from "@hvelv/ui/components/icons/LinkedInIcon";
import { Input } from "@hvelv/ui/components/input";
import { OtpInput } from "@hvelv/ui/components/otpInput";
import { Separator } from "@hvelv/ui/components/separator";

import {
  EMAIL_OTP_LENGTH,
  type AuthFlowMode,
  type EmailAuthMethod,
} from "@/features/auth/hooks/useAuthFlow";
import { authClient } from "@/features/auth/shared/core/authClient.ts";
import {
  createAuthEmailSchema,
  logInPasswordSchema,
  signUpPasswordSchema,
} from "@/features/auth/shared/messages/authFormSchemas.ts";

import { AuthSplitLayout } from "./AuthSplitLayout";
import {
  CheckEmailInboxNotice,
  type CheckEmailInboxVariant,
} from "./CheckEmailInboxNotice";
import { PasswordInputField } from "./PasswordInputField";
import { PasswordRequirementsRow } from "./PasswordRequirementsRow";

const LastUsedTag = () => {
  const { t } = useLingui();
  return (
    <Badge
      variant="secondary"
      size="xs"
      className="pointer-events-none absolute -top-3 -right-3 z-10 shrink-0 px-2! font-normal"
    >
      {t`Last`}
    </Badge>
  );
};

interface InviteContext {
  organizationName: string;
  organizationSlug: string;
}

type AuthLoadingState =
  | "email-otp"
  | "verify-otp"
  | "resend-otp"
  | "email-password"
  | "resend-verification"
  | "google"
  | "linkedin"
  | "apple"
  | "passkey"
  | null;

interface AuthFormProps {
  mode: AuthFlowMode;
  title: string;
  showEmailForm: boolean;
  emailAuthMethod: EmailAuthMethod;
  onEmailAuthMethodChange: (method: EmailAuthMethod) => void;
  loading: AuthLoadingState;
  otpSent?: boolean | undefined;
  sentEmail?: string | undefined;
  otpValue?: string | undefined;
  resendCooldown?: number | undefined;
  checkEmailVariant?: CheckEmailInboxVariant | undefined;
  error?: string | null | undefined;
  invitationContext?: InviteContext | null | undefined;
  defaultEmail?: string | undefined;
  alternateAuthHref: string;
  forgotPasswordHref?: string | undefined;
  onGoogleSignIn: () => void;
  onLinkedInSignIn: () => void;
  onAppleSignIn?: (() => void) | undefined;
  onPasskeySignIn?: (() => void) | undefined;
  onPasskeyEmailFieldFocus?: (() => void) | undefined;
  onEmailContinue: () => void;
  onBackToLogIn: () => void;
  onRewriteEmail?: (() => void) | undefined;
  onOtpEmailSubmit: (email: string) => void;
  onOtpChange?: ((value: string) => void) | undefined;
  onOtpVerify?: ((code: string) => void) | undefined;
  onResendOtp?: (() => void) | undefined;
  onEmailPasswordSubmit: (email: string, password: string) => void;
  onResendVerificationEmail?: (() => void) | undefined;
}

type EmailValues = { email: string };
type EmailPasswordValues = { email: string; password: string };

const AUTH_EMAIL_INPUT_ID = "auth-email";
// HTML autocomplete token (technical value, not UI copy).
const USERNAME_WEBAUTHN_AUTOCOMPLETE = "username webauthn" as const;

const LegalText = ({ mode }: { mode: AuthFlowMode }) => {
  if (mode === "log-in") {
    return null;
  }

  return (
    <div className="text-muted-foreground mt-8 w-full text-center text-xs">
      <Trans>
        By signing up, you agree to Hvelv&apos;s{" "}
        <Link
          href={PUBLIC_TERMS_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="text-foreground hover:underline"
        >
          Terms of Service
        </Link>{" "}
        and{" "}
        <Link
          href={PUBLIC_PRIVACY_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="text-foreground hover:underline"
        >
          Privacy Policy
        </Link>
        .
      </Trans>
    </div>
  );
};

const AuthButton = ({
  onClick,
  disabled,
  loading,
  loadingType,
  variant = "default",
  right,
  children,
}: {
  onClick: () => void;
  disabled: boolean;
  loading: AuthLoadingState;
  loadingType: AuthLoadingState;
  variant?: "default" | "secondary" | undefined;
  right?: React.ReactNode | undefined;
  children: React.ReactNode;
}) => (
  <Button
    onClick={onClick}
    disabled={disabled}
    className="relative w-full cursor-pointer overflow-visible! rounded-md"
    size="xl"
    variant={variant}
    type="button"
    loading={loading === loadingType}
    icon={loading !== loadingType ? children : undefined}
    right={right}
  />
);

const BackButton = ({
  onClick,
  text,
}: {
  onClick: () => void;
  text: string;
}) => (
  <Button
    onClick={onClick}
    type="button"
    variant="link"
    className="cursor-pointer text-sm"
    icon={<ArrowLeftIcon size={16} />}
    text={text}
  />
);

const InvitationBanner = ({
  organizationName,
}: {
  organizationName: string;
}) => (
  <div className="bg-primary/6 rounded-md p-4">
    <div className="flex gap-3">
      <div className="shrink-0">
        <Users className="h-4 w-4" />
      </div>
      <div className="flex-1 space-y-1">
        <p className="text-foreground text-sm font-medium">
          <Trans>You&apos;ve been invited!</Trans>
        </p>
        <p className="text-muted-foreground text-xs">
          <Trans>
            Create an account to join{" "}
            <span className="font-bold">{organizationName}</span>. After you
            sign up, you&apos;ll be able to accept the invitation and join the
            organization.
          </Trans>
        </p>
      </div>
    </div>
  </div>
);

const AlternateAuthLink = ({
  mode,
  href,
}: {
  mode: AuthFlowMode;
  href: string;
}) => {
  const { t } = useLingui();
  return (
    <p className="text-muted-foreground text-center text-sm">
      {mode === "log-in" ? (
        <>
          {t`Don't have an account?`}{" "}
          <Link
            href={href}
            className="text-foreground font-medium hover:underline"
          >
            {t`Sign up`}
          </Link>
        </>
      ) : (
        <>
          {t`Already have an account?`}{" "}
          <Link
            href={href}
            className="text-foreground font-medium hover:underline"
          >
            {t`Log in`}
          </Link>
        </>
      )}
    </p>
  );
};

export function AuthForm({
  mode,
  title,
  showEmailForm,
  emailAuthMethod,
  onEmailAuthMethodChange,
  loading,
  otpSent = false,
  sentEmail = "",
  otpValue = "",
  resendCooldown = 0,
  checkEmailVariant = "email-otp",
  error = null,
  invitationContext,
  defaultEmail,
  alternateAuthHref,
  forgotPasswordHref,
  onGoogleSignIn,
  onLinkedInSignIn,
  onAppleSignIn,
  onPasskeySignIn,
  onPasskeyEmailFieldFocus,
  onEmailContinue,
  onBackToLogIn,
  onRewriteEmail,
  onOtpEmailSubmit,
  onOtpChange,
  onOtpVerify,
  onResendOtp,
  onEmailPasswordSubmit,
  onResendVerificationEmail,
}: AuthFormProps) {
  const { t } = useLingui();
  const isLogIn = mode === "log-in";
  const usePassword = emailAuthMethod === "password";

  const validationMessages = useMemo(
    () => ({
      emailRequired: t`Email is required.`,
      emailInvalid: t`Please enter a valid email address.`,
      passwordRequired: t`Password is required.`,
      passwordMin: t`Password must be at least 8 characters`,
      passwordMax: t`Password must be at most 128 characters`,
      passwordRequirements: t`Password must meet all requirements below`,
    }),
    [t],
  );

  const emailOtpSchema = useMemo(
    () => createAuthEmailSchema(validationMessages),
    [validationMessages],
  );

  const passwordSchema = useMemo(
    () =>
      isLogIn
        ? logInPasswordSchema(validationMessages)
        : signUpPasswordSchema(validationMessages),
    [isLogIn, validationMessages],
  );

  const emailOtpForm = useForm<EmailValues>({
    resolver: zodResolver(emailOtpSchema),
    mode: "onSubmit",
    defaultValues: { email: defaultEmail ?? "" },
  });

  const passwordForm = useForm<EmailPasswordValues>({
    resolver: zodResolver(passwordSchema),
    mode: "onSubmit",
    defaultValues: { email: defaultEmail ?? "", password: "" },
  });

  const passwordValue = passwordForm.watch("password");

  const [lastMethod, setLastMethod] = useState<string | null>(null);

  useEffect(() => {
    setLastMethod(authClient.getLastUsedLoginMethod());
  }, []);

  useEffect(() => {
    if (!showEmailForm || otpSent) return;
    const frame = requestAnimationFrame(() => {
      document.getElementById(AUTH_EMAIL_INPUT_ID)?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [emailAuthMethod, showEmailForm, otpSent]);

  const handleOtpEmailSubmit = (data: EmailValues) => {
    onOtpEmailSubmit(data.email);
  };

  const handlePasswordSubmit = (data: EmailPasswordValues) => {
    onEmailPasswordSubmit(data.email, data.password);
  };

  const handleBackToLoginClick = () => {
    emailOtpForm.reset();
    passwordForm.reset();
    onBackToLogIn();
  };

  const handleRewriteEmailClick = () => {
    emailOtpForm.reset();
    passwordForm.reset();
    onRewriteEmail?.();
  };

  const toggleEmailAuthMethod = () => {
    emailOtpForm.reset();
    passwordForm.reset();
    onEmailAuthMethodChange(usePassword ? "email-otp" : "password");
  };

  const isSubmitDisabled = !!loading;
  const isOtpComplete = otpValue.length === EMAIL_OTP_LENGTH;
  const cooldownLabel = `${Math.floor(resendCooldown / 60)}:${String(
    resendCooldown % 60,
  ).padStart(2, "0")}`;
  const resendLabel =
    resendCooldown > 0 ? t`Resend code in ${cooldownLabel}` : t`Resend code`;

  const rightPanel = (() => {
    const showVerifyAccountStep =
      checkEmailVariant === "verify-account" && sentEmail.length > 0;
    if (showEmailForm && (otpSent || showVerifyAccountStep)) {
      const showResendVerification =
        checkEmailVariant === "verify-account" && !!onResendVerificationEmail;
      const showOtpStep = checkEmailVariant === "email-otp";

      return (
        <div className="w-full max-w-sm space-y-6">
          <h1 className="text-center text-xl">
            <Trans>Check your email inbox</Trans>
          </h1>
          {error ? (
            <p className="text-destructive text-center text-sm font-semibold">
              {error}
            </p>
          ) : null}
          {showOtpStep ? (
            <div className="space-y-5">
              <div className="flex justify-center">
                <OtpInput
                  value={otpValue}
                  onChange={onOtpChange ?? (() => {})}
                  disabled={!!loading}
                  autoFocus
                />
              </div>
              <Button
                type="button"
                className="relative w-full cursor-pointer rounded-md"
                disabled={!isOtpComplete || !!loading}
                size="xl"
                variant="default"
                loading={loading === "verify-otp"}
                onClick={() => onOtpVerify?.(otpValue)}
                text={t`Verify code`}
              />
              <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-4 text-xs">
                <button
                  type="button"
                  onClick={handleRewriteEmailClick}
                  disabled={!!loading}
                  className="text-muted-foreground hover:text-foreground cursor-pointer justify-self-end underline-offset-3 transition-colors enabled:hover:underline enabled:hover:decoration-dotted disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Trans>Change email</Trans>
                </button>
                <div
                  role="separator"
                  className="text-muted-foreground opacity-60"
                >
                  <DotIcon className="h-4 w-4" />
                </div>
                <button
                  type="button"
                  onClick={onResendOtp}
                  disabled={resendCooldown > 0 || !!loading}
                  className="text-muted-foreground hover:text-foreground cursor-pointer justify-self-start underline-offset-3 transition-colors enabled:hover:underline enabled:hover:decoration-dotted disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading === "resend-otp" ? (
                    <Trans>Sending…</Trans>
                  ) : (
                    resendLabel
                  )}
                </button>
              </div>
              <p className="text-muted-foreground text-center text-xs">
                <Trans>
                  Code sent to{" "}
                  <span className="text-foreground font-medium">
                    {sentEmail}
                  </span>
                  . It expires in 5 minutes.
                </Trans>
              </p>
            </div>
          ) : (
            <CheckEmailInboxNotice
              email={sentEmail}
              variant={checkEmailVariant}
              className="text-center [&_p]:text-center"
              footer={
                <>
                  {showResendVerification ? (
                    <div className="flex justify-center pt-2">
                      <Button
                        type="button"
                        variant="link"
                        className="h-auto p-0 text-sm"
                        disabled={!!loading}
                        loading={loading === "resend-verification"}
                        onClick={onResendVerificationEmail}
                        text={t`Resend verification email`}
                      />
                    </div>
                  ) : null}
                  <Separator className="my-4" />
                  <div className="flex justify-center">
                    <BackButton
                      onClick={handleRewriteEmailClick}
                      text={t`Rewrite email`}
                    />
                  </div>
                </>
              }
            />
          )}
          <LegalText mode={mode} />
        </div>
      );
    }

    if (showEmailForm) {
      return (
        <div className="w-full max-w-sm space-y-6">
          <div className="space-y-4">
            <h1 className="text-center text-xl">{title}</h1>
            {invitationContext && (
              <InvitationBanner
                organizationName={invitationContext.organizationName}
              />
            )}
            {error && (
              <p className="text-destructive text-sm font-semibold">{error}</p>
            )}
            {usePassword ? (
              <form
                onSubmit={passwordForm.handleSubmit(handlePasswordSubmit)}
                className="space-y-4"
                noValidate
              >
                <div className="space-y-2">
                  <label htmlFor={AUTH_EMAIL_INPUT_ID} className="sr-only">
                    {t`Email address`}
                  </label>
                  <Input
                    id={AUTH_EMAIL_INPUT_ID}
                    type="email"
                    placeholder={t`Enter your email address`}
                    disabled={!!loading}
                    autoComplete="username"
                    aria-invalid={
                      passwordForm.formState.errors.email ? true : undefined
                    }
                    aria-describedby={
                      passwordForm.formState.errors.email
                        ? `${AUTH_EMAIL_INPUT_ID}-error`
                        : undefined
                    }
                    className={`h-11 w-full rounded-md ${
                      passwordForm.formState.errors.email
                        ? "border-destructive focus:border-destructive"
                        : ""
                    }`}
                    autoFocus
                    {...passwordForm.register("email")}
                  />
                  {passwordForm.formState.errors.email && (
                    <div
                      id={`${AUTH_EMAIL_INPUT_ID}-error`}
                      role="alert"
                      className="text-destructive flex items-center text-sm"
                    >
                      {passwordForm.formState.errors.email.message}
                    </div>
                  )}
                </div>
                <div className="space-y-2">
                  <label htmlFor="password" className="sr-only">
                    {t`Password`}
                  </label>
                  <PasswordInputField
                    id="password"
                    placeholder={t`Enter your password`}
                    disabled={!!loading}
                    autoComplete={isLogIn ? "current-password" : "new-password"}
                    aria-invalid={
                      passwordForm.formState.errors.password ? true : undefined
                    }
                    aria-describedby={
                      passwordForm.formState.errors.password
                        ? "password-error"
                        : undefined
                    }
                    className={`h-11 w-full rounded-md ${
                      passwordForm.formState.errors.password
                        ? "border-destructive focus:border-destructive"
                        : ""
                    }`}
                    {...passwordForm.register("password")}
                  />
                  {passwordForm.formState.errors.password && (
                    <div
                      id="password-error"
                      role="alert"
                      className="text-destructive flex items-center text-sm"
                    >
                      {passwordForm.formState.errors.password.message}
                    </div>
                  )}
                  {!isLogIn ? (
                    <PasswordRequirementsRow password={passwordValue} />
                  ) : null}
                </div>
                {isLogIn && forgotPasswordHref ? (
                  <div className="flex justify-end">
                    <Button
                      variant="link"
                      className="h-auto p-0 text-sm"
                      asChild
                    >
                      <Link
                        href={forgotPasswordHref}
                      >{t`Forgot password?`}</Link>
                    </Button>
                  </div>
                ) : null}
                <Button
                  type="submit"
                  className="relative w-full cursor-pointer rounded-md"
                  disabled={isSubmitDisabled}
                  size="xl"
                  variant="default"
                  loading={loading === "email-password"}
                  text={isLogIn ? t`Log in` : t`Sign up`}
                />
              </form>
            ) : (
              <form
                onSubmit={emailOtpForm.handleSubmit(handleOtpEmailSubmit)}
                className="space-y-4"
                noValidate
              >
                <div className="space-y-2">
                  <label htmlFor={AUTH_EMAIL_INPUT_ID} className="sr-only">
                    {t`Email address`}
                  </label>
                  <Input
                    id={AUTH_EMAIL_INPUT_ID}
                    type="email"
                    placeholder={t`Enter your email address`}
                    disabled={!!loading}
                    autoComplete={
                      isLogIn ? USERNAME_WEBAUTHN_AUTOCOMPLETE : "username"
                    }
                    aria-invalid={
                      emailOtpForm.formState.errors.email ? true : undefined
                    }
                    aria-describedby={
                      emailOtpForm.formState.errors.email
                        ? `${AUTH_EMAIL_INPUT_ID}-error`
                        : undefined
                    }
                    className={`h-11 w-full rounded-md ${
                      emailOtpForm.formState.errors.email
                        ? "border-destructive focus:border-destructive"
                        : ""
                    }`}
                    autoFocus
                    {...emailOtpForm.register("email")}
                    onFocus={() => {
                      onPasskeyEmailFieldFocus?.();
                    }}
                  />
                  {emailOtpForm.formState.errors.email && (
                    <div
                      id={`${AUTH_EMAIL_INPUT_ID}-error`}
                      role="alert"
                      className="text-destructive flex items-center text-sm"
                    >
                      {emailOtpForm.formState.errors.email.message}
                    </div>
                  )}
                </div>
                <Button
                  type="submit"
                  className="relative w-full cursor-pointer rounded-md"
                  disabled={isSubmitDisabled}
                  size="xl"
                  variant="default"
                  loading={loading === "email-otp"}
                  text={t`Continue with email`}
                />
              </form>
            )}
            <div className="text-center">
              <Button
                type="button"
                variant="link"
                className="cursor-pointer text-sm"
                onClick={toggleEmailAuthMethod}
                text={
                  usePassword
                    ? t`Email me a code instead`
                    : t`Use email and password instead`
                }
              />
            </div>
            <div className="text-center">
              <BackButton onClick={handleBackToLoginClick} text={t`Back`} />
            </div>
          </div>
          <LegalText mode={mode} />
        </div>
      );
    }

    return (
      <div className="w-full max-w-sm space-y-6">
        <h1 className="text-center text-xl">{title}</h1>
        {invitationContext && (
          <InvitationBanner
            organizationName={invitationContext.organizationName}
          />
        )}
        {error && (
          <p className="text-destructive text-sm font-semibold">{error}</p>
        )}
        <div className="flex flex-col gap-5">
          <AuthButton
            onClick={onEmailContinue}
            disabled={!!loading}
            loading={loading}
            loadingType="email-otp"
            variant="secondary"
            right={
              lastMethod === "email-otp" || lastMethod === "email" ? (
                <LastUsedTag />
              ) : undefined
            }
          >
            <Mail className="h-5 w-5" aria-hidden />
            {t`Continue with email`}
          </AuthButton>
          <div className="flex items-center gap-3">
            <Separator className="flex-1" />
            <span className="text-muted-foreground shrink-0 text-xs">
              {t`or`}
            </span>
            <Separator className="flex-1" />
          </div>
          <AuthButton
            onClick={onGoogleSignIn}
            disabled={!!loading}
            loading={loading}
            loadingType="google"
            right={lastMethod === "google" ? <LastUsedTag /> : undefined}
          >
            <GoogleIcon />
            {t`Continue with Google`}
          </AuthButton>
          <AuthButton
            onClick={onLinkedInSignIn}
            disabled={!!loading}
            loading={loading}
            loadingType="linkedin"
            right={lastMethod === "linkedin" ? <LastUsedTag /> : undefined}
          >
            <LinkedInIcon />
            {t`Continue with LinkedIn`}
          </AuthButton>
          {onAppleSignIn ? (
            <AuthButton
              onClick={onAppleSignIn}
              disabled={!!loading}
              loading={loading}
              loadingType="apple"
              right={lastMethod === "apple" ? <LastUsedTag /> : undefined}
            >
              <AppleIcon />
              {t`Continue with Apple`}
            </AuthButton>
          ) : null}
          {isLogIn && onPasskeySignIn ? (
            <AuthButton
              onClick={onPasskeySignIn}
              disabled={!!loading}
              loading={loading}
              loadingType="passkey"
              variant="secondary"
              right={lastMethod === "passkey" ? <LastUsedTag /> : undefined}
            >
              <Fingerprint className="h-5 w-5" aria-hidden />
              {t`Log in with passkey`}
            </AuthButton>
          ) : null}
        </div>
        <AlternateAuthLink mode={mode} href={alternateAuthHref} />
        <LegalText mode={mode} />
      </div>
    );
  })();

  return (
    <AuthSplitLayout>
      <div className="mx-auto w-full max-w-md">{rightPanel}</div>
    </AuthSplitLayout>
  );
}
