import { safeDestr } from "destr";

import type { DataroomView } from "@/features/datarooms/server";
import {
  readViewErrBody,
  ViewApiError,
} from "@/features/viewer/shared/utils/tracking/viewApi.ts";

export type PostDataroomViewBody = {
  linkId: string;
  dataRoomId: string;
  viewType: "DATAROOM_VIEW";
  email?: string | undefined;
  password?: string | undefined;
  code?: string | undefined;
  token?: string | null | undefined;
  name?: string | undefined;
  preview?: boolean | undefined;
  previewToken?: string | undefined;
  userId?: string | null | undefined;
  invite?: string | undefined;
};

export type PostDataroomViewMessages = {
  unauthorized: string;
  genericError: string;
  emptyServerResponse: string;
  invalidServerResponse: string;
};

export async function postDataroomView(
  body: PostDataroomViewBody,
  messages: PostDataroomViewMessages,
): Promise<DataroomView> {
  const response = await fetch("/api/view-dataroom", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const text = await response.text();
  if (!response.ok) {
    let body: unknown = null;
    try {
      body = text.trim() ? safeDestr<unknown>(text) : null;
    } catch {
      // Non-JSON error body: only the default message is known.
    }
    // The body carries the gate's resetVerification and session hint.
    throw new ViewApiError(
      readViewErrBody(body),
      response.status,
      messages.unauthorized,
    );
  }

  if (!text.trim()) {
    throw new Error(messages.emptyServerResponse);
  }

  try {
    return safeDestr<DataroomView>(text);
  } catch {
    throw new Error(messages.invalidServerResponse);
  }
}
