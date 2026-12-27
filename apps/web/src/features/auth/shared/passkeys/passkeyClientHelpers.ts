import type { I18n, MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import {
  browserSupportsPasskeys,
  browserSupportsWebAuthn,
  sendSignal,
  startRegistration,
  WebAuthnAbortService,
  WebAuthnError,
  type PublicKeyCredentialCreationOptionsJSON as PasskeyOptions,
} from "@simplewebauthn/browser";

import { sourceMessageText } from "@hvelv/shared/lib/i18n/msgTr";

import { authClient } from "@/features/auth/shared/core/authClient.ts";
import { authErrorCodeMessage } from "@/features/auth/shared/messages/betterAuthMessages.ts";

export type AuthFetchOutcome<T> = {
  data: T | null;
  error?: unknown;
};

const PASSKEY_CEREMONY_TIMEOUT = "PASSKEY_CEREMONY_TIMEOUT";
const PASSKEY_OPTIONS_TIMEOUT = "PASSKEY_OPTIONS_TIMEOUT";
const PASSKEY_VERIFY_TIMEOUT = "PASSKEY_VERIFY_TIMEOUT";

const OPTIONS_MS = 15_000;
const CEREMONY_MS = 60_000;
const VERIFY_MS = 15_000;

const CEREMONY_COPY = msg`No passkey UI appeared. Use Touch ID when prompted, or try Safari.`;
const OPTIONS_TIMEOUT_COPY = msg`Could not start passkey setup. Check your connection.`;
const VERIFY_TIMEOUT_COPY = msg`Passkey created but save timed out. Refresh and check the list.`;
const BAD_ORIGIN_COPY = msg`Open http://localhost:3000 (not 127.0.0.1).`;
const SESSION_NOT_FRESH_COPY = msg`Sign in again.`;
const LAST_PASSKEY_COPY = msg`Add another sign-in method first.`;
const USER_VERIFICATION_COPY = msg`Confirm with Face ID, Touch ID, or PIN.`;

/** Callers without an i18n instance get the source message. */
function renderCopy(
  descriptor: MessageDescriptor,
  i18n: I18n | undefined,
): string {
  return i18n ? i18n._(descriptor) : sourceMessageText(descriptor);
}

function isSecurePasskeyContext(): boolean {
  return typeof window !== "undefined" && window.isSecureContext;
}

function isPasskeyApiAvailable(): boolean {
  return typeof PublicKeyCredential !== "undefined";
}

/** WebAuthn rpID is hostname; 127.0.0.1 ≠ localhost. */
function isPasskeyOriginSupported(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname;
  return host !== "127.0.0.1" && host !== "[::1]" && host !== "0.0.0.0";
}

type PasskeyEnvIssue = "insecure" | "unsupported" | "bad-origin";

export function getPasskeyEnvIssue(): PasskeyEnvIssue | null {
  if (!isSecurePasskeyContext()) return "insecure";
  if (!isPasskeyApiAvailable()) return "unsupported";
  if (!isPasskeyOriginSupported()) return "bad-origin";
  return null;
}

export async function getPasskeyCapabilityIssue(): Promise<PasskeyEnvIssue | null> {
  const sync = getPasskeyEnvIssue();
  if (sync) return sync;
  if (!browserSupportsWebAuthn()) return "unsupported";
  try {
    if (!(await browserSupportsPasskeys())) return "unsupported";
  } catch {
    return "unsupported";
  }
  return null;
}

export function isPasskeyCancelError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  if (error instanceof WebAuthnError) {
    if (
      error.code === "ERROR_CEREMONY_ABORTED" ||
      error.name === "AbortError" ||
      error.name === "NotAllowedError"
    ) {
      return true;
    }
  }
  const raw = error as {
    name?: unknown;
    code?: unknown;
    message?: unknown;
  };
  const name = typeof raw.name === "string" ? raw.name : "";
  if (name === "AbortError" || name === "NotAllowedError") return true;
  const code = typeof raw.code === "string" ? raw.code : "";
  if (
    code === "AUTH_CANCELLED" ||
    code === "ERROR_CEREMONY_ABORTED" ||
    code === "REGISTRATION_CANCELLED"
  ) {
    return true;
  }
  const message =
    typeof raw.message === "string" ? raw.message.toLowerCase() : "";
  return message.includes("cancel") || message.includes("abort");
}

function codedError(code: string, message: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string };
  err.code = code;
  return err;
}

export function mapPasskeyErrorMessage(
  error: unknown,
  fallback: string,
  i18n?: I18n,
): string {
  if (!error || typeof error !== "object") return fallback;
  const raw = error as {
    code?: unknown;
    message?: unknown;
  };
  const code = typeof raw.code === "string" ? raw.code : "";
  if (code === PASSKEY_CEREMONY_TIMEOUT) return renderCopy(CEREMONY_COPY, i18n);
  if (code === PASSKEY_OPTIONS_TIMEOUT) {
    return renderCopy(OPTIONS_TIMEOUT_COPY, i18n);
  }
  if (code === PASSKEY_VERIFY_TIMEOUT) {
    return renderCopy(VERIFY_TIMEOUT_COPY, i18n);
  }
  if (code === "PASSKEY_BAD_ORIGIN") {
    return renderCopy(BAD_ORIGIN_COPY, i18n);
  }
  if (code && i18n) {
    const mapped = authErrorCodeMessage(code, i18n);
    if (mapped) return mapped;
  }
  if (code === "SESSION_NOT_FRESH")
    return renderCopy(SESSION_NOT_FRESH_COPY, i18n);
  if (code === "LAST_PASSKEY") {
    return renderCopy(LAST_PASSKEY_COPY, i18n);
  }
  if (code === "PASSKEY_USER_VERIFICATION_REQUIRED") {
    return renderCopy(USER_VERIFICATION_COPY, i18n);
  }
  const message = typeof raw.message === "string" ? raw.message.trim() : "";
  return message || fallback;
}

async function withTimeout<T>(
  work: Promise<T>,
  ms: number,
  code: string,
  message: string,
  onTimeout?: () => void,
): Promise<T> {
  work.catch(() => {});
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          onTimeout?.();
          reject(codedError(code, message));
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Modal login ceremonies only - not Conditional UI. */
export async function withPasskeyCeremonyTimeout<T>(
  work: Promise<T>,
  ms = CEREMONY_MS,
): Promise<T> {
  return withTimeout(
    work,
    ms,
    PASSKEY_CEREMONY_TIMEOUT,
    CEREMONY_COPY.message ?? "",
    () => WebAuthnAbortService.cancelCeremony(),
  );
}

export function signalUnknownPasskey(credentialID: string): void {
  if (typeof window === "undefined") return;
  const id = credentialID.trim();
  if (!id) return;
  void sendSignal({
    signalName: "unknownCredential",
    rpID: window.location.hostname,
    credentialID: id,
  }).catch(() => {});
}

export type PasskeyRegistration =
  | { status: "ok" }
  | { status: "cancelled" }
  | { status: "insecure" }
  | { status: "unsupported" }
  | { status: "bad-origin" }
  | { status: "error"; error: unknown };

export type PasskeyRegisterResult = PasskeyRegistration | { status: "busy" };

interface PasskeyRegisterMessages {
  badOrigin: string;
  insecure: string;
  unsupported: string;
  fallback: string;
}

type PasskeyRegisterOutcome =
  | { status: "ok" }
  | { status: "skipped" }
  | { status: "error"; message: string };

export function resolvePasskeyRegister(
  result: PasskeyRegisterResult,
  messages: PasskeyRegisterMessages,
  i18n?: I18n,
): PasskeyRegisterOutcome {
  switch (result.status) {
    case "ok":
      return { status: "ok" };
    case "busy":
    case "cancelled":
      return { status: "skipped" };
    case "bad-origin":
      return { status: "error", message: messages.badOrigin };
    case "insecure":
      return { status: "error", message: messages.insecure };
    case "unsupported":
      return { status: "error", message: messages.unsupported };
    case "error":
      return {
        status: "error",
        message: mapPasskeyErrorMessage(result.error, messages.fallback, i18n),
      };
  }
}

export async function registerPasskey(
  name: string,
  password?: string,
): Promise<PasskeyRegistration> {
  const issue = await getPasskeyCapabilityIssue();
  if (issue) return { status: issue };

  try {
    const passkeyOptions = await withTimeout(
      authClient.$fetch<PasskeyOptions>("/passkey/generate-register-options", {
        method: "GET",
        query: {
          name,
        },
        throw: false,
      }),
      OPTIONS_MS,
      PASSKEY_OPTIONS_TIMEOUT,
      OPTIONS_TIMEOUT_COPY.message ?? "",
    );

    if (!passkeyOptions.data) {
      const err = passkeyOptions.error;
      if (isPasskeyCancelError(err)) return { status: "cancelled" };
      return { status: "error", error: err };
    }

    let attestation: Awaited<ReturnType<typeof startRegistration>>;
    try {
      attestation = await withTimeout(
        startRegistration({ optionsJSON: passkeyOptions.data }),
        CEREMONY_MS,
        PASSKEY_CEREMONY_TIMEOUT,
        CEREMONY_COPY.message ?? "",
        () => WebAuthnAbortService.cancelCeremony(),
      );
    } catch (e) {
      if (isPasskeyCancelError(e)) return { status: "cancelled" };
      return { status: "error", error: e };
    }

    const { clientExtensionResults: _ext, ...responseBody } = attestation;
    const verified = await withTimeout(
      authClient.$fetch<unknown>("/passkey/verify-registration", {
        method: "POST",
        body: {
          response: responseBody,
          name,
          // Gate verifies this sudo password pre-handler.
          ...(password ? { password } : {}),
        },
        throw: false,
      }),
      VERIFY_MS,
      PASSKEY_VERIFY_TIMEOUT,
      VERIFY_TIMEOUT_COPY.message ?? "",
    );

    if (!verified.data) {
      const err = verified.error ?? { message: "empty" };
      if (isPasskeyCancelError(err)) return { status: "cancelled" };
      return { status: "error", error: err };
    }

    return { status: "ok" };
  } catch (error) {
    if (isPasskeyCancelError(error)) return { status: "cancelled" };
    return { status: "error", error };
  }
}
