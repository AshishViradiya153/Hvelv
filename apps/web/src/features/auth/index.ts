export {
  SessionProvider,
  useSessionContext,
  useCurrentUser,
  useActiveOrganizationId,
} from "./hooks/useSessionContext";
export { useAuthFlow } from "./hooks/useAuthFlow";
export { AuthForm } from "./components/AuthForm";
export {
  AuthSplitLayout,
  AuthVerifyPageShell,
} from "./components/AuthSplitLayout";
export { AuthVerifyPanel } from "./components/AuthVerifyPanel";
export { PasswordInputField } from "./components/PasswordInputField";
export { PasswordRequirementsRow } from "./components/PasswordRequirementsRow";
export { OnboardingPage } from "./components/OnboardingClient/OnboardingPage";
export { LayoutClient } from "./components/welcome/LayoutClient";
export { WelcomePage } from "./components/welcome/WelcomePage";
export { default as EmailCard } from "./components/welcome/emailCard";

export { AccountProfilePage } from "./components/account/AccountProfilePage";
export { AccountPasskeysPage } from "./components/account/AccountPasskeysPage";
export { AccountSecurityPage } from "./components/account/AccountSecurityPage";
export { AccountExperiencePage } from "./components/account/AccountExperiencePage";
export { AccountTwoFactorSetupPage } from "./components/account/AccountTwoFactorSetupPage";
export { CheckEmailInboxNotice } from "./components/CheckEmailInboxNotice";
export { useLinkedAccounts } from "./hooks/useLinkedAccounts";
export { usePasskeyRegister } from "./hooks/usePasskeyRegister";
export { usePasskeys } from "./hooks/usePasskeys";

export {
  getAbsoluteUrl,
  safeInviteFlag,
  safeReturnToParam,
} from "./shared/flows/safeRedirect";
export {
  activeCooldownEmail,
  markResetFlowDone,
  readResetFlowStage,
  setResetFlowStage,
} from "./shared/password/passwordResetUi";
export { authErrorMessage } from "./shared/messages/betterAuthMessages";
export {
  ROLE_RANK,
  contentScopeForRole,
  hasAtLeastRole,
  isAdmin,
  isOwner,
  roleDenial,
  type Role,
  type RoleRequirement,
} from "./shared/roles";
export { refreshSession } from "./shared/core/authClient.ts";
export {
  buildLogInUrl,
  LOG_IN_PATH,
  postResetRedirects,
  RESET_PASSWORD_PATH,
  shouldSkipServerSessionSeed,
  SKIP_SESSION_SEED_HEADER,
  trustedResetVerifyUrl,
} from "./shared/core/authRoutes";
export { createAuthEmailSchema } from "./shared/messages/authFormSchemas";
export { authClient } from "./shared/core/authClient";
export {
  authErrorCode,
  is2faSessionError,
} from "./shared/messages/betterAuthError";
export { TRUST_DEVICE_MAX_AGE_DAYS } from "./shared/two-factor/twoFactorPolicy";
export { normalizeBackupCode } from "./shared/two-factor/backupCode";
export { normalizeRecoveryCode } from "./shared/two-factor/recoveryCode";
export { resetPasswordSchema } from "./shared/password/passwordRequirements";
export { obfuscateEmail } from "./shared/flows/verifyLinkSession.client.ts";

export { PasswordResetMailButton } from "./components/PasswordResetMailButton";
export { createApiKeySchema } from "./shared/api-key/schemas";
export { buildSignUpUrl, isInviteReturnTo } from "./shared/core/authRoutes";
export { safeInviteToken } from "./shared/flows/safeRedirect";
export { OTP_RESEND_COOLDOWN_SECONDS } from "./shared/messages/authFlowMessages";
export { getAuthenticatorName } from "./shared/passkeys/passkeyAuthenticatorName";
export {
  passkeyClient,
  type PasskeyRecord,
} from "./shared/passkeys/passkeyClient";
export {
  mapPasskeyErrorMessage,
  resolvePasskeyRegister,
  signalUnknownPasskey,
} from "./shared/passkeys/passkeyClientHelpers";
export { useResetCooldown } from "./shared/password/passwordReset.client";
export {
  copyBackupCodes,
  downloadBackupCodes,
  setPendingEnrollment,
} from "./shared/two-factor/twoFactorEnrollment";
export { generateOTP, isEmailMatched, newId } from "./shared/utils/authUtils";

export { type Organization, type Session } from "./shared/core/authClient";
export type { MemberRole } from "@hvelv/db/enums";

export { StepPlans } from "./components/welcome/onboarding/plans/StepPlans";
export { API_KEY_OWNERS, updateApiKeySchema } from "./shared/api-key/schemas";
export { requestPasswordReset, signOut } from "./shared/core/authClient";
export {
  isAuthRoutePath,
  isPasswordResetAuthPath,
} from "./shared/core/authRoutes";
export {
  getTrustedAppOrigin,
  safeRedirectPath,
} from "./shared/flows/safeRedirect";
export { type ResetValues } from "./shared/password/passwordRequirements";
export {
  discardResetSession,
  useResetFlowGuard,
  useResetSession,
} from "./shared/password/passwordReset.client";
export { hasAtLeastRole as isPermissionSubset } from "./shared/roles";
export {
  generateRecoveryCode,
  hashRecoveryCode,
} from "./shared/two-factor/recoveryCode";
export { type Enrollment } from "./shared/two-factor/twoFactorEnrollment";
export {
  INCOMPLETE_ENROLLMENT_CODES,
  RECOVERY_CODE_EXPIRY_SEC,
  TWO_FACTOR_ISSUER,
} from "./shared/two-factor/twoFactorPolicy";
