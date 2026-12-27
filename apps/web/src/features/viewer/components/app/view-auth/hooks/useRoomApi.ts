"use client";

import { useCallback } from "react";
import { useLingui } from "@lingui/react/macro";

import type { DataroomView } from "@/features/datarooms/server";
import type { LinkContext } from "@/lib/actions/linkData";

import { postDataroomView } from "../postDataroomView";

export interface CallDataroomApiOptions {
  email?: string | undefined;
  password?: string | undefined;
  code?: string | undefined;
  name?: string | undefined;
}

export function useRoomApi(
  link: LinkContext["link"],
  previewToken?: string,
  userId?: string | null,
  inviteToken?: string,
) {
  const { t } = useLingui();

  const callDataroomApi = useCallback(
    async (params: CallDataroomApiOptions): Promise<DataroomView> => {
      if (!link) {
        throw new Error(t`Link not found`);
      }
      const dataRoomId = link.dataRoomId;
      if (!dataRoomId) {
        throw new Error(t`Data room not found`);
      }
      return postDataroomView(
        {
          linkId: link.id,
          dataRoomId,
          viewType: "DATAROOM_VIEW",
          email: params.email ?? "",
          password: params.password,
          code: params.code,
          name: params.name,
          preview: Boolean(previewToken),
          previewToken,
          userId,
          invite: inviteToken,
        },
        {
          unauthorized: t`Unauthorized.`,
          genericError: t`Unauthorized.`,
          emptyServerResponse: t`Empty response from server. Please try again.`,
          invalidServerResponse: t`Invalid response from server. Please try again.`,
        },
      );
    },
    [link, previewToken, userId, inviteToken, t],
  );

  return callDataroomApi;
}
