"use client";

import { useMemo, useRef } from "react";
import { useLingui } from "@lingui/react/macro";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { OTP_RESEND_COOLDOWN_SECONDS } from "@/features/auth";
import type {
  DataroomPreview,
  DataroomView,
} from "@/features/datarooms/server";
import { parseAuthResult } from "@/features/viewer/components/app/shared/collectAuthClient";
import type { ViewAuthValues } from "@/features/viewer/components/app/shared/viewAuthTypes";
import { scopeDataRoomId } from "@/features/viewer/components/app/shared/viewAuthUtils";
import { toViewPayload } from "@/features/viewer/components/app/shared/viewTypes";
import {
  callViewApi,
  hasViewPayload,
  isViewErr,
  ViewApiError,
  type ViewResponse,
} from "@/features/viewer/shared/utils/tracking/viewApi.ts";
import { completeViewAccess } from "@/features/viewer/shared/view/auth/gate/viewAccessClient.ts";
import type { LinkContext } from "@/lib/actions/linkData";
import { requestErrorMessage } from "@/lib/api/clientErrors";
import {
  pleaseAccept,
  pleaseCompleteRequired,
  pleaseEnterCode,
} from "@/lib/errors";

type SessionHint = {
  sessionId?: string | undefined;
  viewerEmail?: string | undefined;
};

type RoomViewData = {
  viewId?: string | undefined;
  viewerId?: string | null | undefined;
  viewAssetToken?: string | undefined;
  previewData?: DataroomPreview | undefined;
  viewerEmail?: string | undefined;
};

interface FormSubmissionOptions {
  link: LinkContext["link"];
  values: ViewAuthValues;
  trimmedEmail: string;
  otpCode: string;
  showOtpInput: boolean;
  isEmailRequired: boolean;
  requiresAgreement: boolean;
  isAgreementAccepted: boolean;
  isDataroomLink: boolean;
  hasValidSession: boolean;
  documentId?: string | undefined;
  dataRoomId?: string | undefined;
  previewToken?: string | undefined;
  userId?: string | null | undefined;
  inviteToken?: string | undefined;
  isLoading: boolean;
  validateEmailInput: (email: string) => boolean;
  setIsLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  setShowOtpInput: (show: boolean) => void;
  setOtpCode: (code: string) => void;
  setResendCooldown: (seconds: number) => void;
  setStoredEmail: (email: string) => void;
  handleSessionEmail: (data: SessionHint, fallbackEmail?: string) => void;
  onViewDataReady: (
    viewPayload: ReturnType<typeof toViewPayload> | RoomViewData,
  ) => void;
  callDataroomApi: (params: {
    email?: string | undefined;
    password?: string | undefined;
    code?: string | undefined;
    name?: string | undefined;
  }) => Promise<DataroomView>;
  /** Called when the server rejects the stored agreement acceptance. */
  onAgreementInvalidated?: (() => void) | undefined;
}

/** The credentials one submit sends; everything else is the same every time. */
type AuthFields = {
  email: string;
  password?: string | undefined;
  code?: string | undefined;
};

/** What a response asks the form to do. */
type AuthOutcome =
  | { kind: "otp" }
  | {
      kind: "error";
      message: string;
      resetVerification: boolean;
      code?: string | undefined;
    }
  | {
      kind: "done";
      data: ReturnType<typeof toViewPayload> | RoomViewData;
    };

/** The submit gate rejected the stored agreement acceptance (the version was
 * replaced, or its pages are still processing): the checkbox is stale. */
const AGREEMENT_INVALIDATION_CODES = new Set([
  "AUTH_AGREEMENT_REQUIRED",
  "AUTH_AGREEMENT_PROCESSING",
]);

function roomOutcome(data: DataroomView, email: string): AuthOutcome {
  if (data.type === "email-verification") return { kind: "otp" };
  if (data.message && data.message !== "View recorded") {
    return {
      kind: "error",
      message: data.message,
      resetVerification: Boolean(data.resetVerification),
    };
  }
  return {
    kind: "done",
    data: {
      viewId: data.viewId,
      viewerId: data.viewerId,
      viewAssetToken: data.viewAssetToken,
      previewData: data.previewData,
      viewerEmail: data.viewerEmail || email || undefined,
    },
  };
}

function documentOutcome(
  data: ViewResponse,
  linkId: string,
  email: string,
  incompleteMessage: string,
): AuthOutcome {
  if (isViewErr(data)) {
    return {
      kind: "error",
      message: data.message,
      resetVerification: Boolean(data.resetVerification),
      code: data.code,
    };
  }
  if (data.type === "email-verification") return { kind: "otp" };
  if (hasViewPayload(data)) return { kind: "done", data: toViewPayload(data) };
  const authView = parseAuthResult(data, { linkId, email });
  return authView
    ? { kind: "done", data: authView }
    : { kind: "error", message: incompleteMessage, resetVerification: false };
}

export function useFormSubmission({
  link,
  values,
  trimmedEmail,
  otpCode,
  showOtpInput,
  isEmailRequired,
  requiresAgreement,
  isAgreementAccepted,
  isDataroomLink,
  hasValidSession,
  documentId,
  dataRoomId,
  previewToken,
  userId,
  inviteToken,
  isLoading,
  validateEmailInput,
  setIsLoading,
  setError,
  setShowOtpInput,
  setOtpCode,
  setResendCooldown,
  setStoredEmail,
  handleSessionEmail,
  onViewDataReady,
  callDataroomApi,
  onAgreementInvalidated,
}: FormSubmissionOptions) {
  const { t, i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  // Enter + click land before `isLoading` re-renders; a ref blocks the second.
  const inFlightRef = useRef(false);

  const validateForm = (): boolean => {
    if (!link) {
      setError(t`Link not found`);
      return false;
    }
    if (hasValidSession || isLoading) return false;
    if (requiresAgreement && !values.firstName.trim()) {
      setError(t(pleaseCompleteRequired));
      return false;
    }
    if (requiresAgreement && !isAgreementAccepted) {
      setError(t(pleaseAccept(t`the agreement`)));
      return false;
    }
    return !isEmailRequired || validateEmailInput(trimmedEmail);
  };

  /** One request shape for both endpoints; the server decides the next step. */
  const submitAuth = async (
    linkId: string,
    fields: AuthFields,
  ): Promise<AuthOutcome> => {
    const name = requiresAgreement ? values.firstName.trim() : undefined;
    try {
      if (isDataroomLink) {
        const data = await callDataroomApi({
          ...fields,
          name,
        });
        handleSessionEmail(data, trimmedEmail);
        return roomOutcome(data, trimmedEmail);
      }
      const data = await callViewApi(
        {
          linkId,
          ...fields,
          firstName: name,
          documentId: documentId || link?.documentId,
          dataRoomId: scopeDataRoomId(
            link?.linkType,
            dataRoomId || link?.dataRoomId,
          ),
          previewToken,
          userId,
          invite: inviteToken,
        },
        tr,
      );
      handleSessionEmail(data, trimmedEmail);
      return documentOutcome(
        data,
        linkId,
        trimmedEmail,
        t`Authentication incomplete. Please try again.`,
      );
    } catch (err) {
      if (err instanceof ViewApiError) {
        // The room endpoint throws its gate errors; they still carry the
        // session hint and whether the code must be requested again.
        handleSessionEmail(err.body, trimmedEmail);
        return {
          kind: "error",
          message: err.message,
          resetVerification: Boolean(err.body.resetVerification),
          code: err.body.code,
        };
      }
      throw err;
    }
  };

  const applyOutcome = (outcome: AuthOutcome) => {
    if (outcome.kind === "otp") {
      setStoredEmail(trimmedEmail);
      setShowOtpInput(true);
      setOtpCode("");
      setResendCooldown(OTP_RESEND_COOLDOWN_SECONDS);
      return;
    }
    if (outcome.kind === "error") {
      // Show the server's message; reset the code step only when it asks to.
      if (outcome.resetVerification) {
        setShowOtpInput(false);
        setOtpCode("");
      }
      if (outcome.code && AGREEMENT_INVALIDATION_CODES.has(outcome.code)) {
        onAgreementInvalidated?.();
      }
      setError(outcome.message);
      return;
    }
    setStoredEmail(trimmedEmail);
    completeViewAccess({
      setViewData: onViewDataReady,
      data: outcome.data,
      cleanUrl: true,
    });
  };

  /** The credentials this link asks for at this step, or an error to show. */
  const fieldsForStep = (): AuthFields | string => {
    const linkEnablePassword = link?.enablePassword ?? false;
    const email =
      isEmailRequired || requiresAgreement || link?.emailAuthenticated
        ? trimmedEmail
        : "";
    if (showOtpInput) {
      const code = otpCode.replace(/\D/g, "");
      if (code.length !== 6) return t(pleaseEnterCode(6));
      return {
        email: trimmedEmail,
        code,
        password: linkEnablePassword ? values.password : undefined,
      };
    }
    if (linkEnablePassword) {
      if (!values.password.trim()) {
        return link?.emailAuthenticated
          ? t(pleaseCompleteRequired)
          : t`Password is required.`;
      }
      return { email, password: values.password };
    }
    return { email };
  };

  return async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (inFlightRef.current || !validateForm() || !link) return;

    inFlightRef.current = true;
    setIsLoading(true);
    setError(null);
    try {
      const fields = fieldsForStep();
      if (typeof fields === "string") {
        setError(fields);
        return;
      }
      applyOutcome(await submitAuth(link.id, fields));
    } catch (err) {
      setError(
        requestErrorMessage(
          err,
          t`Network error. Please check your connection and try again.`,
        ),
      );
    } finally {
      inFlightRef.current = false;
      setIsLoading(false);
    }
  };
}
