"use client";

import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";

export function AuthSubmitButton({
  disabled,
  loading,
  flags,
  linkType,
}: {
  disabled: boolean;
  loading: boolean;
  flags: {
    hasValidSession: boolean;
    showOtpInput: boolean;
    needsAgreement: boolean;
    isDataroomLink: boolean;
  };
  linkType: string;
}) {
  const { t } = useLingui();

  const text = loading
    ? flags.hasValidSession
      ? t`Loading your content`
      : flags.showOtpInput
        ? t`Verifying`
        : flags.needsAgreement
          ? t`Please wait`
          : flags.isDataroomLink
            ? t`Opening dataroom`
            : linkType === "FILE_REQUEST_LINK"
              ? t`Opening upload`
              : t`Opening document`
    : flags.showOtpInput
      ? t`Verify & Continue`
      : flags.needsAgreement
        ? t`Accept and Continue`
        : t`Continue`;

  return (
    <Button
      type="submit"
      className="w-full cursor-pointer"
      disabled={disabled}
      size="xl"
      variant="default"
      loading={loading}
      text={text}
    />
  );
}
