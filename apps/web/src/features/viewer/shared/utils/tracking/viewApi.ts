import { msg } from "@lingui/core/macro";
import { safeDestr } from "destr";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import type { CustomFieldInput } from "@/features/links";
import type { ViewProcessingStatus } from "@/features/viewer/components/app/shared/viewTypes";
import { readRestErrorBody } from "@/lib/api/clientErrors";
import type { JsonObject } from "@/lib/types/jsonValue";

export interface ViewRequest {
  linkId: string;
  email?: string | undefined;
  password?: string | undefined;
  code?: string | undefined;
  firstName?: string | undefined;
  documentId?: string | null | undefined;
  dataRoomId?: string | null | undefined;
  token?: string | undefined;
  preview?: boolean | undefined;
  previewToken?: string | undefined;
  userId?: string | null | undefined;
  invite?: string | undefined;
}

export interface ViewOk {
  message?: string | undefined;
  type?: string | undefined;
  verified?: boolean | undefined;
  /** Presence marker (real token lives in the httpOnly `hvelv_vft_*` cookie). */
  verificationToken?: boolean | undefined;
  file?: string | undefined;
  pages?:
    | Array<{
        url: string;
        pageNumber: number;
        file?: string | undefined;
        pageLinks?: Array<{ href: string; coords: string }> | undefined;
        metadata?:
          | {
              width?: number | undefined;
              height?: number | undefined;
              scaleFactor?: number | undefined;
              originalWidth?: number | undefined;
              originalHeight?: number | undefined;
              scaledWidth?: number | undefined;
              scaledHeight?: number | undefined;
            }
          | undefined;
      }>
    | undefined;
  fileType?: string | undefined;
  contentType?: string | null | undefined;
  viewerEmail?: string | undefined;
  linkName?: string | undefined;
  totalPages?: number | undefined;
  downloadOnly?: boolean | undefined;
  documentName?: string | undefined;
  viewId?: string | undefined;
  viewerId?: string | null | undefined;
  sessionId?: string | undefined;
  versionNumber?: number | undefined;
  externalUri?: string | undefined;
  viewOrientation?: "HORIZONTAL" | "VERTICAL" | undefined;
  canDownload?: boolean | undefined;
  allowDownload?: boolean | undefined;
  enableSearch?: boolean | undefined;
  /** docs/slides with no pages yet; pdf keeps its original-file fallback. */
  processingStatus?: ViewProcessingStatus | undefined;
  /** True when the viewer can offer text search (a servable PDF exists). */
  searchablePdf?: boolean | undefined;
  enableScreenshotProtection?: boolean | undefined;
  /** Plan-gated, already resolved by the server. Never re-gate on the client. */
  enableScreenFencing?: boolean | undefined;
  enableQA?: boolean | undefined;
  isTeamMember?: boolean | undefined;
  customFields?: Array<CustomFieldInput> | undefined;
}

interface ViewErr {
  message: string;
  code?: string | undefined;
  type?: string | undefined;
  resetVerification?: boolean | undefined;
  sessionId?: string | undefined;
  viewerEmail?: string | undefined;
}

export type ViewResponse = ViewOk | ViewErr;

export type ViewErrBody = {
  message?: string | undefined;
  code?: string | undefined;
  resetVerification?: boolean | undefined;
  sessionId?: string | undefined;
  viewerEmail?: string | undefined;
};

/** A view endpoint error: flat gate errors or the REST envelope. */
export function readViewErrBody(body: unknown): ViewErrBody {
  if (!body || typeof body !== "object") return {};
  const { message, code } = readRestErrorBody(body, 0, "");
  const flat = body as ViewErrBody;
  return {
    message: message || undefined,
    code,
    resetVerification: flat.resetVerification === true || undefined,
    sessionId: typeof flat.sessionId === "string" ? flat.sessionId : undefined,
    viewerEmail:
      typeof flat.viewerEmail === "string" ? flat.viewerEmail : undefined,
  };
}

/** A failed view-endpoint call, carrying everything the server said. */
export class ViewApiError extends Error {
  readonly body: ViewErrBody;
  readonly status: number;
  constructor(body: ViewErrBody, status: number, fallbackMessage: string) {
    super(body.message || fallbackMessage);
    this.name = "ViewApiError";
    this.body = body;
    this.status = status;
  }
}

export type AuthOnlyView = {
  viewId?: string | undefined;
  viewerId?: string | null | undefined;
  viewerEmail?: string | undefined;
};

export function toAuthOnlyView(
  data: ViewOk,
  fallbackEmail?: string,
): AuthOnlyView {
  return {
    viewId: data.viewId,
    viewerId: data.viewerId ?? null,
    viewerEmail: data.viewerEmail ?? fallbackEmail,
  };
}

export function isAuthOnlyViewSuccess(
  response: ViewResponse,
): response is ViewOk {
  if (!isViewOk(response)) {
    return false;
  }

  if (hasViewPayload(response)) {
    return false;
  }

  if (response.type === "email-verification" || response.verified === true) {
    return false;
  }

  return Boolean(
    response.message === AUTH_ONLY_SUCCESS_MESSAGE ||
    (response.viewId && response.verificationToken),
  );
}

export function hasViewPayload(response: unknown): boolean {
  if (!response || typeof response !== "object") {
    return false;
  }

  const data = response as ViewOk;

  return Boolean(
    data.downloadOnly ||
    data.file?.trim() ||
    (data.pages && data.pages.length > 0) ||
    data.externalUri?.trim() ||
    data.processingStatus,
  );
}

const AUTH_ONLY_SUCCESS_MESSAGE = "Authentication successful.";

function isAuthOnlySuccessMessage(response: unknown): boolean {
  return (
    response !== null &&
    typeof response === "object" &&
    (response as ViewOk).message === AUTH_ONLY_SUCCESS_MESSAGE
  );
}

function isAuthStep(response: unknown): boolean {
  if (!response || typeof response !== "object") {
    return false;
  }

  return (
    "verificationToken" in response ||
    "verified" in response ||
    (response as { type?: string | undefined }).type === "email-verification"
  );
}

export function isViewErr(response: ViewResponse): response is ViewErr {
  if (isAuthStep(response)) {
    return false;
  }

  if (hasViewPayload(response)) {
    return false;
  }

  if (isAuthOnlySuccessMessage(response)) {
    return false;
  }

  return "message" in response;
}

export function isViewOk(response: ViewResponse): response is ViewOk {
  return !isViewErr(response);
}

export async function callViewApi(
  request: ViewRequest,
  translate: MsgTr,
): Promise<ViewResponse> {
  const body: JsonObject = {
    linkId: request.linkId,
  };

  // Email is optional (for agreement response updates)
  if (request.email) {
    body["email"] = request.email.trim();
  }

  // Empty string must still reach the API so it can validate an empty password
  if (request.password !== undefined) {
    body["password"] = request.password;
  }

  if (request.code) {
    body["code"] = request.code.replace(/\D/g, "");
  }

  if (request.firstName) {
    body["name"] = request.firstName;
  }

  if (request.documentId) {
    body["documentId"] = request.documentId;
  }

  if (request.dataRoomId) {
    body["dataRoomId"] = request.dataRoomId;
  }

  if (request.token) {
    body["token"] = request.token;
  }

  if (request.preview || request.previewToken) {
    body["preview"] = true;
  }

  if (request.previewToken) {
    body["previewToken"] = request.previewToken;
  }

  if (request.invite) {
    body["invite"] = request.invite;
  }

  if (request.userId) {
    body["userId"] = request.userId;
  }

  const response = await fetch("/api/view", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  const text = await response.text();
  if (!text.trim()) {
    const err: ViewErr = {
      message: response.ok
        ? translate(msg`Empty response from server. Please try again.`)
        : response.statusText || translate(msg`Request failed.`),
      code: "EMPTY_RESPONSE",
    };
    return err;
  }
  try {
    const data = safeDestr<ViewResponse>(text);
    if (!response.ok) {
      const err = readViewErrBody(data);
      return {
        ...err,
        message: err.message || translate(msg`Request failed.`),
        code: err.code ?? "REQUEST_FAILED",
      };
    }
    if (isViewErr(data)) {
      return {
        message: data.message || translate(msg`Request failed.`),
        code: data.code ?? "REQUEST_FAILED",
      };
    }
    return data;
  } catch {
    return {
      message: response.ok
        ? translate(msg`Invalid response from server. Please try again.`)
        : response.statusText || translate(msg`Request failed.`),
      code: response.ok ? "INVALID_RESPONSE" : "REQUEST_FAILED",
    };
  }
}
