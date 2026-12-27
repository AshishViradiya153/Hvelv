"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useSearchParams } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import type { CheckEmailInboxVariant } from "@/features/auth/components/CheckEmailInboxNotice";
import {
  authClient,
  sendVerificationEmail,
  signIn,
  signUp,
} from "@/features/auth/shared/core/authClient.ts";
import {
  buildForgotPasswordUrl,
  buildLogInUrl,
  buildSignUpUrl,
  isInviteReturnTo,
  LOGIN_PWD_PARAM,
} from "@/features/auth/shared/core/authRoutes.ts";
import {
  getAbsoluteUrl,
  safeReturnToParam,
} from "@/features/auth/shared/flows/safeRedirect.ts";
import {
  authFlowMessages,
  EMAIL_OTP_LENGTH,
  OTP_RESEND_COOLDOWN_SECONDS,
} from "@/features/auth/shared/messages/authFlowMessages.ts";
import { isEmailNotVerifiedError } from "@/features/auth/shared/messages/betterAuthError.ts";
import {
  authErrorCodeMessage,
  authErrorMessage,
  getUrlAuthError,
} from "@/features/auth/shared/messages/betterAuthMessages.ts";
import {
  getPasskeyCapabilityIssue,
  getPasskeyEnvIssue,
  isPasskeyCancelError,
  mapPasskeyErrorMessage,
  withPasskeyCeremonyTimeout,
} from "@/features/auth/shared/passkeys/passkeyClientHelpers.ts";

export type AuthFlowMode = "log-in" | "sign-up";

export type EmailAuthMethod = "email-otp" | "password";

export { EMAIL_OTP_LENGTH };

const isAppleSignInEnabled = Boolean(
  process.env["NEXT_PUBLIC_APPLE_CLIENT_ID"]?.["trim"](),
);

type LoadingState =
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

function hasEmailQuery(params: URLSearchParams): boolean {
  return params.get("email") === "1" || params.get("showEmail") === "1";
}

function emailModeFromCookie(): EmailAuthMethod {
  return authClient.getLastUsedLoginMethod() === "email"
    ? "password"
    : "email-otp";
}

function emailModeFromParams(params: URLSearchParams): EmailAuthMethod {
  return params.get(LOGIN_PWD_PARAM) === "1" ? "password" : "email-otp";
}

function getAuthErrorPath(mode: AuthFlowMode, returnTo: string) {
  return mode === "log-in"
    ? buildLogInUrl({ returnTo })
    : buildSignUpUrl({ returnTo });
}

function isTwoFactorRedirect(data: unknown): boolean {
  return (
    typeof data === "object" &&
    data !== null &&
    (data as { twoFactorRedirect?: unknown }).twoFactorRedirect === true
  );
}

function reportAuthError(
  error: unknown,
  i18n: Parameters<typeof authErrorMessage>[1],
  setError: (message: string) => void,
): void {
  const message = authErrorMessage(error, i18n);
  setError(message);
  toast.error(message);
}

export function useAuthFlow(mode: AuthFlowMode) {
  const { t, i18n } = useLingui();
  const searchParams = useSearchParams();
  const openEmailFromUrl = hasEmailQuery(searchParams);
  const [showEmailForm, setShowEmailForm] = useState(openEmailFromUrl);
  // Cookie value is client-only; derive it after hydration.
  const cookieMethod = useSyncExternalStore<EmailAuthMethod>(
    () => () => {},
    () => emailModeFromCookie(),
    () => "email-otp",
  );
  const [emailAuthMethodOverride, setEmailAuthMethodOverride] =
    useState<EmailAuthMethod | null>(null);
  const emailAuthMethod =
    emailAuthMethodOverride ??
    (openEmailFromUrl ? emailModeFromParams(searchParams) : cookieMethod);
  const setEmailAuthMethod = setEmailAuthMethodOverride;
  const [loading, setLoading] = useState<LoadingState>(null);
  const [otpSent, setOtpSent] = useState(false);
  const [sentEmail, setSentEmail] = useState("");
  const [otpValue, setOtpValue] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [checkEmailVariant, setCheckEmailVariant] =
    useState<CheckEmailInboxVariant>("email-otp");
  const [error, setError] = useState<string | null>(null);
  const [urlErrorDismissed, setUrlErrorDismissed] = useState(false);

  const clearError = useCallback(() => {
    setError(null);
    setUrlErrorDismissed(true);
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(
      () => setResendCooldown((s) => Math.max(0, s - 1)),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  const returnTo = safeReturnToParam(searchParams.get("returnTo")) ?? "/";

  const errorFromSearchParams = useMemo(() => {
    const errorCode = getUrlAuthError(searchParams);
    if (!errorCode) return null;

    const mapped = authErrorCodeMessage(errorCode, i18n);
    if (mapped) return mapped;

    return mode === "log-in"
      ? t(authFlowMessages.logInFailedGeneric)
      : t(authFlowMessages.signUpFailedGeneric);
  }, [i18n, mode, searchParams, t]);

  const displayError =
    error ?? (urlErrorDismissed ? null : errorFromSearchParams);

  const passkeyConditionalPrimed = useRef(false);
  const passkeyCeremonyInFlight = useRef(false);
  const passkeyConditionalAbort = useRef<AbortController | null>(null);
  const otpVerifyInFlight = useRef(false);

  const getNewUserCallbackURL = useCallback(() => {
    return isInviteReturnTo(returnTo) ? returnTo : "/welcome";
  }, [returnTo]);

  const handlePasskeySignIn = useCallback(async () => {
    if (mode !== "log-in") return;
    const envIssue = await getPasskeyCapabilityIssue();
    if (envIssue === "insecure" || envIssue === "unsupported") {
      toast.error(t(authFlowMessages.passkeysNeedHttps));
      return;
    }
    if (envIssue === "bad-origin") {
      toast.error(t`Open http://localhost:3000 (not 127.0.0.1).`);
      return;
    }
    if (passkeyConditionalAbort.current) {
      passkeyConditionalAbort.current.abort();
      passkeyConditionalAbort.current = null;
      passkeyConditionalPrimed.current = false;
      passkeyCeremonyInFlight.current = false;
    } else if (passkeyCeremonyInFlight.current) {
      return;
    }
    clearError();
    setLoading("passkey");
    passkeyCeremonyInFlight.current = true;
    let didNavigate = false;
    const hasNavigated = (): boolean => didNavigate;
    try {
      const { error } = await withPasskeyCeremonyTimeout(
        (async () => {
          return await signIn.passkey({
            autoFill: false,
            fetchOptions: {
              onSuccess: (ctx) => {
                if (isTwoFactorRedirect(ctx.data)) return;
                didNavigate = true;
                window.location.assign(getAbsoluteUrl(returnTo));
              },
            },
          });
        })(),
      );
      if (error) {
        if (isPasskeyCancelError(error)) return;
        const message = mapPasskeyErrorMessage(
          error,
          authErrorMessage(error, i18n),
          i18n,
        );
        setError(message);
        toast.error(message);
      }
    } catch (err) {
      if (isPasskeyCancelError(err)) {
        return;
      }
      const message = mapPasskeyErrorMessage(
        err,
        authErrorMessage(err, i18n),
        i18n,
      );
      setError(message);
      toast.error(message);
    } finally {
      passkeyCeremonyInFlight.current = false;
      if (!hasNavigated()) {
        setLoading(null);
      }
    }
  }, [clearError, i18n, mode, returnTo, t]);

  const startSocialSignIn = useCallback(
    async (
      provider: "google" | "linkedin" | "apple",
      redirectMessage: typeof authFlowMessages.redirectingToGoogle,
    ) => {
      clearError();
      setLoading(provider);

      try {
        const callbackURL = getAbsoluteUrl(returnTo);
        const newUserCallbackURLAbsolute = getAbsoluteUrl(
          getNewUserCallbackURL(),
        );
        const errorCallbackURL = getAbsoluteUrl(
          getAuthErrorPath(mode, returnTo),
        );

        const { error } = await signIn.social({
          provider,
          callbackURL,
          errorCallbackURL,
          newUserCallbackURL: newUserCallbackURLAbsolute,
        });

        if (error) {
          reportAuthError(error, i18n, setError);
          setLoading(null);
        } else {
          toast.loading(t(redirectMessage));
        }
      } catch (err) {
        reportAuthError(err, i18n, setError);
        setLoading(null);
      }
    },
    [clearError, getNewUserCallbackURL, i18n, mode, returnTo, t],
  );

  const handleGoogleSignIn = useCallback(() => {
    void startSocialSignIn("google", authFlowMessages.redirectingToGoogle);
  }, [startSocialSignIn]);

  const handleLinkedInSignIn = useCallback(() => {
    void startSocialSignIn("linkedin", authFlowMessages.redirectingToLinkedIn);
  }, [startSocialSignIn]);

  const handleAppleSignIn = useCallback(() => {
    void startSocialSignIn("apple", authFlowMessages.redirectingToApple);
  }, [startSocialSignIn]);

  const showOtpStep = useCallback(
    (email: string) => {
      setShowEmailForm(true);
      setOtpSent(true);
      setSentEmail(email);
      setOtpValue("");
      setCheckEmailVariant("email-otp");
      setResendCooldown(OTP_RESEND_COOLDOWN_SECONDS);
      clearError();
    },
    [clearError],
  );

  const handleSendOtp = useCallback(
    async (email: string) => {
      clearError();
      setLoading("email-otp");

      try {
        const { error } = await authClient.emailOtp.sendVerificationOtp({
          email,
          type: "sign-in",
        });

        if (error) {
          reportAuthError(error, i18n, setError);
        } else {
          showOtpStep(email);
          toast.success(t(authFlowMessages.otpSent));
        }
      } catch (err) {
        reportAuthError(err, i18n, setError);
      } finally {
        setLoading(null);
      }
    },
    [clearError, i18n, showOtpStep, t],
  );

  const handleVerifyOtp = useCallback(
    async (code: string) => {
      const otp = code.replace(/\D/g, "");
      if (otp.length !== EMAIL_OTP_LENGTH || otpVerifyInFlight.current) return;
      if (!sentEmail) return;
      otpVerifyInFlight.current = true;
      clearError();
      setLoading("verify-otp");
      let didNavigate = false;
      const hasNavigated = (): boolean => didNavigate;

      try {
        const destination =
          mode === "log-in"
            ? getAbsoluteUrl(returnTo)
            : getAbsoluteUrl(getNewUserCallbackURL());
        const name = sentEmail.split("@")[0] || t`Customer`;
        const { error } = await signIn.emailOtp(
          { email: sentEmail, otp, name },
          {
            onSuccess(context) {
              if (isTwoFactorRedirect(context.data)) return;
              didNavigate = true;
              toast.success(t(authFlowMessages.otpVerified));
              window.location.assign(destination);
            },
          },
        );

        if (error) {
          reportAuthError(error, i18n, setError);
          if (!hasNavigated()) setOtpValue("");
        }
      } catch (err) {
        reportAuthError(err, i18n, setError);
        setOtpValue("");
      } finally {
        otpVerifyInFlight.current = false;
        // A successful verify navigates via onSuccess; any other outcome must
        // release the spinner, otherwise the form looks permanently "refreshing".
        if (!hasNavigated()) setLoading(null);
      }
    },
    [clearError, getNewUserCallbackURL, i18n, mode, returnTo, sentEmail, t],
  );

  const handleOtpChange = useCallback(
    (value: string) => {
      const numeric = value.replace(/\D/g, "").slice(0, EMAIL_OTP_LENGTH);
      setOtpValue(numeric);
      if (numeric.length === EMAIL_OTP_LENGTH) {
        void handleVerifyOtp(numeric);
      }
    },
    [handleVerifyOtp],
  );

  const handleResendOtp = useCallback(async () => {
    if (!sentEmail || resendCooldown > 0) return;
    clearError();
    setLoading("resend-otp");

    try {
      const { error } = await authClient.emailOtp.sendVerificationOtp({
        email: sentEmail,
        type: "sign-in",
      });

      if (error) {
        reportAuthError(error, i18n, setError);
      } else {
        setOtpValue("");
        setResendCooldown(OTP_RESEND_COOLDOWN_SECONDS);
        toast.success(t(authFlowMessages.otpResent));
      }
    } catch (err) {
      reportAuthError(err, i18n, setError);
    } finally {
      setLoading(null);
    }
  }, [clearError, i18n, resendCooldown, sentEmail, t]);

  const handleEmailPassword = useCallback(
    async (email: string, password: string) => {
      clearError();
      setLoading("email-password");

      try {
        const callbackURL =
          mode === "log-in"
            ? getAbsoluteUrl(returnTo)
            : getAbsoluteUrl(getNewUserCallbackURL());

        if (mode === "log-in") {
          let didNavigate = false;
          const hasNavigated = (): boolean => didNavigate;
          const { error } = await signIn.email(
            {
              email,
              password,
              callbackURL,
            },
            {
              onSuccess(context) {
                if (isTwoFactorRedirect(context.data)) return;
                didNavigate = true;
                window.location.assign(callbackURL);
              },
            },
          );

          if (error) {
            if (isEmailNotVerifiedError(error)) {
              setShowEmailForm(true);
              setOtpSent(false);
              setSentEmail(email);
              setCheckEmailVariant("verify-account");
              clearError();
              toast.message(t(authFlowMessages.verifyEmailBeforeSignIn));
            } else {
              reportAuthError(error, i18n, setError);
            }
            setLoading(null);
          } else if (!hasNavigated()) {
            setLoading(null);
          }
        } else {
          const name = email.split("@")[0] || t`Customer`;
          const { error } = await signUp.email({
            email,
            password,
            name,
            callbackURL,
          });

          if (error) {
            reportAuthError(error, i18n, setError);
          } else {
            setShowEmailForm(true);
            setOtpSent(false);
            setSentEmail(email);
            setCheckEmailVariant("verify-account");
            toast.success(t(authFlowMessages.verificationEmailSent));
          }
          setLoading(null);
        }
      } catch (err) {
        reportAuthError(err, i18n, setError);
        setLoading(null);
      }
    },
    [clearError, getNewUserCallbackURL, i18n, mode, returnTo, t],
  );

  const handleResendEmail = useCallback(async () => {
    if (!sentEmail) return;

    clearError();
    setLoading("resend-verification");

    try {
      const callbackURL = getAbsoluteUrl(
        mode === "sign-up" ? getNewUserCallbackURL() : returnTo,
      );
      const { error } = await sendVerificationEmail({
        email: sentEmail,
        callbackURL,
      });

      if (error) {
        reportAuthError(error, i18n, setError);
      } else {
        toast.success(t(authFlowMessages.verificationEmailSent));
      }
    } catch (err) {
      reportAuthError(err, i18n, setError);
    } finally {
      setLoading(null);
    }
  }, [clearError, getNewUserCallbackURL, i18n, mode, returnTo, sentEmail, t]);

  const resetPasskeyState = useCallback(() => {
    passkeyConditionalAbort.current?.abort();
    passkeyConditionalAbort.current = null;
    passkeyConditionalPrimed.current = false;
    passkeyCeremonyInFlight.current = false;
  }, []);

  useEffect(() => {
    return () => {
      passkeyConditionalAbort.current?.abort();
      passkeyConditionalAbort.current = null;
    };
  }, []);

  const resetOtpState = useCallback(() => {
    otpVerifyInFlight.current = false;
    setOtpValue("");
    setResendCooldown(0);
  }, []);

  const handleEmailContinue = useCallback(() => {
    setShowEmailForm(true);
    setOtpSent(false);
    setSentEmail("");
    setCheckEmailVariant("email-otp");
    clearError();
    setEmailAuthMethod(emailModeFromCookie());
    resetPasskeyState();
    resetOtpState();
    setLoading(null);
  }, [clearError, resetOtpState, resetPasskeyState, setEmailAuthMethod]);

  const handleBackToLogIn = useCallback(() => {
    setShowEmailForm(false);
    setOtpSent(false);
    setSentEmail("");
    setCheckEmailVariant("email-otp");
    clearError();
    setEmailAuthMethod("email-otp");
    resetPasskeyState();
    resetOtpState();
    setLoading(null);
  }, [clearError, resetOtpState, resetPasskeyState, setEmailAuthMethod]);

  const handleRewriteEmail = useCallback(() => {
    setOtpSent(false);
    setSentEmail("");
    setCheckEmailVariant("email-otp");
    clearError();
    resetPasskeyState();
    resetOtpState();
    setLoading(null);
  }, [clearError, resetOtpState, resetPasskeyState]);

  const primePasskeyAutofill = useCallback(() => {
    if (mode !== "log-in") return;
    if (otpSent) return;
    if (getPasskeyEnvIssue()) return;
    if (passkeyCeremonyInFlight.current) return;
    if (
      typeof PublicKeyCredential === "undefined" ||
      typeof PublicKeyCredential.isConditionalMediationAvailable !== "function"
    ) {
      return;
    }

    void PublicKeyCredential.isConditionalMediationAvailable().then(
      (available) => {
        if (!available) return;
        if (passkeyCeremonyInFlight.current) return;
        if (passkeyConditionalPrimed.current) return;

        passkeyConditionalAbort.current?.abort();
        const abort = new AbortController();
        passkeyConditionalAbort.current = abort;
        passkeyConditionalPrimed.current = true;
        passkeyCeremonyInFlight.current = true;
        void (async () => {
          await signIn.passkey({
            autoFill: true,
            fetchOptions: {
              signal: abort.signal,
              onSuccess: (ctx) => {
                if (isTwoFactorRedirect(ctx.data)) return;
                window.location.assign(getAbsoluteUrl(returnTo));
              },
              onError: (context) => {
                const code: unknown = context.error["code"];
                if (
                  code === "AUTH_CANCELLED" ||
                  code === "ERROR_CEREMONY_ABORTED"
                ) {
                  return;
                }

                reportAuthError(context.error, i18n, setError);
              },
            },
          });
        })()
          ["catch"]((err: unknown) => {
            if (abort.signal.aborted) return;
            // Settled failures may re-prime on next focus.
            passkeyConditionalPrimed.current = false;
            if (isPasskeyCancelError(err)) {
              return;
            }

            const code =
              err && typeof err === "object" && "code" in err
                ? (err as { code?: unknown }).code
                : undefined;
            if (
              code === "AUTH_CANCELLED" ||
              code === "ERROR_CEREMONY_ABORTED"
            ) {
              return;
            }

            reportAuthError(err, i18n, setError);
          })
          ["finally"](() => {
            if (passkeyConditionalAbort.current === abort) {
              passkeyConditionalAbort.current = null;
            }
            passkeyCeremonyInFlight.current = false;
          });
      },
    );
  }, [i18n, mode, otpSent, returnTo]);

  const alternateAuthHref = useMemo(() => {
    if (mode === "log-in") {
      return buildSignUpUrl({ returnTo });
    }
    return buildLogInUrl({ returnTo });
  }, [mode, returnTo]);

  const forgotPasswordHref = useMemo(
    () => (mode === "log-in" ? buildForgotPasswordUrl(returnTo) : undefined),
    [mode, returnTo],
  );

  return {
    showEmailForm,
    emailAuthMethod,
    setEmailAuthMethod,
    loading,
    otpSent,
    sentEmail,
    otpValue,
    resendCooldown,
    checkEmailVariant,
    error: displayError,
    alternateAuthHref,
    forgotPasswordHref,
    handleGoogleSignIn,
    handleLinkedInSignIn,
    handleAppleSignIn: isAppleSignInEnabled ? handleAppleSignIn : undefined,
    handlePasskeySignIn,
    primePasskeyAutofill,
    handleSendOtp,
    handleVerifyOtp,
    handleOtpChange,
    handleResendOtp,
    handleEmailPassword,
    handleResendEmail,
    handleEmailContinue,
    handleBackToLogIn,
    handleRewriteEmail,
  };
}
