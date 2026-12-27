import {
  getTrustedAppOrigin,
  safeRedirectPath,
} from "@/features/auth/shared/flows/safeRedirect.ts";

export const LOG_IN_PATH = "/log-in" as const;
const TWO_FACTOR_PATH = "/log-in/two-factor" as const;
const SIGN_UP_PATH = "/sign-up" as const;
const FORGOT_PASSWORD_PATH = "/forgot-password" as const;
export const RESET_PASSWORD_PATH = "/reset-password" as const;
const RESET_PASSWORD_VERIFY_PATH = "/reset-password/verify" as const;

export const AFTER_PASSWORD_RESET_PARAM = "afterPasswordReset" as const;
export const LOGIN_PWD_PARAM = "pwd" as const;

const AUTH_ROUTE_PREFIXES = [
  LOG_IN_PATH,
  SIGN_UP_PATH,
  FORGOT_PASSWORD_PATH,
  RESET_PASSWORD_PATH,
] as const;

function underPath(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`);
}

export function isAuthRoutePath(pathname: string): boolean {
  return AUTH_ROUTE_PREFIXES.some((prefix) => underPath(pathname, prefix));
}

export function isInviteReturnTo(returnTo: string | null | undefined): boolean {
  if (!returnTo) return false;
  const queryIndex = returnTo.indexOf("?");
  if (queryIndex === -1) return false;
  return (
    new URLSearchParams(returnTo.slice(queryIndex + 1)).get("invite") === "1"
  );
}

export function isPasswordResetAuthPath(pathname: string): boolean {
  return underPath(pathname, RESET_PASSWORD_PATH);
}

type QueryValue = string | boolean | null | undefined;

function withQuery(path: string, params: Record<string, QueryValue>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (
      value === undefined ||
      value === null ||
      value === false ||
      value === ""
    ) {
      continue;
    }
    search.set(key, value === true ? "1" : value);
  }
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}

export const SKIP_SESSION_SEED_HEADER = "x-skip-session-seed";

export function shouldSkipServerSessionSeed(
  headerValue: string | null | undefined,
): boolean {
  return headerValue === "1";
}

function isTrustedResetUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.origin !== getTrustedAppOrigin()) return false;

    const path = parsed.pathname.replace(/\/$/, "") || "/";
    return isPasswordResetAuthPath(path);
  } catch {
    return false;
  }
}

export function buildLogInUrl(options?: {
  returnTo?: string | undefined;
  email?: boolean | undefined;
  pwd?: boolean | undefined;
  error?: string | undefined;
}): string {
  return withQuery(LOG_IN_PATH, {
    returnTo: safeRedirectPath(options?.returnTo),
    email: options?.email,
    [LOGIN_PWD_PARAM]: options?.pwd,
    error: options?.error,
  });
}

export function buildTwoFactorUrl(options?: {
  returnTo?: string | undefined;
}): string {
  return withQuery(TWO_FACTOR_PATH, {
    returnTo: safeRedirectPath(options?.returnTo),
  });
}

export function buildSignUpUrl(options?: {
  returnTo?: string | undefined;
  email?: boolean | undefined;
  error?: string | undefined;
}): string {
  return withQuery(SIGN_UP_PATH, {
    returnTo: safeRedirectPath(options?.returnTo),
    email: options?.email,
    error: options?.error,
  });
}

export function buildForgotPasswordUrl(returnTo?: string): string {
  return withQuery(FORGOT_PASSWORD_PATH, {
    returnTo: safeRedirectPath(returnTo),
  });
}

function resetVerifyUrl(options?: {
  afterPasswordReset?: string | undefined;
}): string {
  return withQuery(RESET_PASSWORD_VERIFY_PATH, {
    [AFTER_PASSWORD_RESET_PARAM]: safeRedirectPath(options?.afterPasswordReset),
  });
}

export function trustedResetVerifyUrl(options?: {
  afterPasswordReset?: string | undefined;
}): string {
  const url = `${getTrustedAppOrigin()}${resetVerifyUrl(options)}`;
  if (!isTrustedResetUrl(url)) {
    throw new Error("Invalid password reset redirect URL");
  }
  return url;
}

export function postResetRedirects(afterPasswordReset?: string | null): {
  safeAfterReset: string | null;
  logInHref: string;
  successRedirectHref: string;
} {
  const safeAfterReset = safeRedirectPath(afterPasswordReset ?? undefined);
  const logInHref = buildLogInUrl({
    returnTo: safeAfterReset ?? undefined,
    email: true,
    pwd: true,
  });
  return {
    safeAfterReset,
    logInHref,
    successRedirectHref: logInHref,
  };
}
