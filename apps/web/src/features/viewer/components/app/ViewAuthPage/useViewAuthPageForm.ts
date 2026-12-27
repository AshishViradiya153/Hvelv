"use client";

import * as React from "react";

import type { ViewAuthValues } from "@/features/viewer/components/app/shared/viewAuthTypes";

export function useViewAuthPageForm(
  initialEmail?: string | null,
  initialFirstName?: string | null,
) {
  const [values, setValues] = React.useState<ViewAuthValues>(() => ({
    email: initialEmail ?? "",
    password: "",
    firstName: initialFirstName?.trim() ?? "",
  }));
  const [emailEditedByUser, setEmailEditedByUser] = React.useState(false);
  const [firstNameEditedByUser, setFirstNameEditedByUser] =
    React.useState(false);

  const [prevInitialEmail, setPrevInitialEmail] = React.useState(initialEmail);
  if (initialEmail !== prevInitialEmail) {
    setPrevInitialEmail(initialEmail);
    const next = initialEmail?.trim();
    if (!emailEditedByUser && next) {
      setValues((prev) => {
        if (prev.email.trim()) return prev;
        return { ...prev, email: next };
      });
    }
  }

  const [prevInitialFirstName, setPrevInitialFirstName] =
    React.useState(initialFirstName);
  if (initialFirstName !== prevInitialFirstName) {
    setPrevInitialFirstName(initialFirstName);
    const next = initialFirstName?.trim();
    if (!firstNameEditedByUser && next) {
      setValues((prev) => {
        if (prev.firstName.trim()) return prev;
        return { ...prev, firstName: next };
      });
    }
  }

  const [isLoading, setIsLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [emailError, setEmailError] = React.useState<string | null>(null);
  const [showOtpInput, setShowOtpInput] = React.useState(false);
  const [otpCode, setOtpCode] = React.useState("");
  const [resendCooldown, setResendCooldown] = React.useState(0);

  React.useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(
      () => setResendCooldown((s) => Math.max(0, s - 1)),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  const handleSessionEmail = React.useCallback(
    (
      data: {
        sessionId?: string | undefined;
        viewerEmail?: string | undefined;
      },
      fallbackEmail?: string,
    ) => {
      if (emailEditedByUser) return;

      const emailFromSession = data.viewerEmail || fallbackEmail;
      if (emailFromSession?.trim() && (data.sessionId || data.viewerEmail)) {
        const trimmedEmail = emailFromSession.trim();
        setValues((prev) => {
          if (prev.email.trim()) return prev;
          return {
            ...prev,
            email: trimmedEmail,
          };
        });
      }
    },
    [emailEditedByUser],
  );

  const handleEmailChange = React.useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setEmailEditedByUser(true);
      setValues((prev) => ({ ...prev, email: value }));
      setShowOtpInput(false);
      setOtpCode("");
      setResendCooldown(0);
      if (error) setError(null);
      if (emailError) setEmailError(null);
    },
    [error, emailError],
  );

  const handleFirstNameChange = React.useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setFirstNameEditedByUser(true);
      setValues((prev) => ({ ...prev, firstName: value }));
    },
    [],
  );

  const handlePasswordChange = React.useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setValues((prev) => ({ ...prev, password: value }));
      if (error) setError(null);
    },
    [error],
  );

  const handleOtpChange = React.useCallback(
    (value: string) => {
      setOtpCode(value);
      if (error) setError(null);
    },
    [error],
  );

  const handleResetOtp = React.useCallback(() => {
    setShowOtpInput(false);
    setOtpCode("");
    setResendCooldown(0);
    setError(null);
  }, []);

  const trimmedEmail = React.useMemo(() => values.email.trim(), [values.email]);

  return {
    values,
    trimmedEmail,
    isLoading,
    setIsLoading,
    error,
    setError,
    emailError,
    setEmailError,
    showOtpInput,
    setShowOtpInput,
    otpCode,
    setOtpCode,
    resendCooldown,
    setResendCooldown,
    handleSessionEmail,
    handleEmailChange,
    handleFirstNameChange,
    handlePasswordChange,
    handleOtpChange,
    handleResetOtp,
  };
}
