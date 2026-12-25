import { msg } from "@lingui/core/macro";

export const sharedEmailMsgs = {
  hopeToSeeYouBack: msg`We hope to see you back on Hvelv.`,
};

export const viewerMsgs = {
  otpPreview: msg`Your verification code`,
  otpHeadline: msg`Verify your email to continue`,
  otpBody: msg`Enter the verification code below to confirm your email address and access the shared content.`,
  otpFootnote: msg`This code expires in 10 minutes. If you didn't request this code, you can safely ignore this email.`,
  subjectOtp: msg`Your verification code for Hvelv`,
} as const;
