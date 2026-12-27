"use client";

import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { msgTr, type MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import type { ViewProcessingStatus } from "@/features/viewer/components/app/shared/viewTypes";
import { ApiRequestError } from "@/lib/api/clientErrors";

type ConversionState = "processing" | "failed" | "ready";

const POLL_INTERVAL_MS = 5000;
const MAX_CONSECUTIVE_FAILURES = 12;

async function readConversionState(
  linkId: string,
  signal: AbortSignal,
  translate: MsgTr,
): Promise<ConversionState> {
  const response = await fetch(
    `/api/view/${encodeURIComponent(linkId)}/processing`,
    {
      headers: { accept: "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      signal,
    },
  );

  if (!response.ok) {
    const statusCode = response.status;
    throw new ApiRequestError({
      message: translate(msg`Conversion status failed (${statusCode})`, {
        statusCode,
      }),
      status: response.status,
    });
  }

  const body: unknown = await response.json();
  const status =
    typeof body === "object" && body !== null && "status" in body
      ? body.status
      : null;

  if (status === "processing" || status === "failed" || status === "ready") {
    return status;
  }
  throw new ApiRequestError({
    message: translate(msg`Conversion status was not understood`),
    status: response.status,
  });
}

/** Reload budget key: one budget per link, document and version. */
export function conversionReloadKey(input: {
  linkId: string;
  documentId?: string | null | undefined;
  versionNumber?: number | null | undefined;
}): string {
  return `hvelv:convert-reloads:${input.linkId}:${input.documentId ?? ""}:${
    input.versionNumber ?? 0
  }`;
}

/** Polls the side-effect-free status route: re-hitting /api/view would mint View rows. */
export function useConversionPoll(input: {
  linkId: string;
  documentId?: string | undefined;
  versionNumber?: number | undefined;
  status: ViewProcessingStatus | undefined;
  onUpdate: (state: ConversionState) => void;
}) {
  const { linkId, documentId, versionNumber, status, onUpdate } = input;
  const { i18n } = useLingui();
  const onUpdateEvent = useEffectEvent((state: ConversionState) =>
    onUpdate(state),
  );

  const enabled =
    status === "PENDING" || status === "PROCESSING" || status === "FAILED";

  const queryClient = useQueryClient();
  const queryKey = useMemo(
    () =>
      [
        "fr-view-processing",
        linkId,
        documentId ?? null,
        versionNumber ?? null,
        i18n.locale,
      ] as const,
    [linkId, documentId, versionNumber, i18n.locale],
  );

  /* eslint-disable @tanstack/query/exhaustive-deps -- locale is in the key; the i18n instance itself is stable */
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => readConversionState(linkId, signal, msgTr(i18n)),
    enabled,
    refetchInterval: (query) =>
      query.state.data === "ready" ||
      query.state.data === "failed" ||
      query.state.fetchFailureCount >= MAX_CONSECUTIVE_FAILURES
        ? false
        : POLL_INTERVAL_MS,
    staleTime: 0,
    retry: false,
  });
  /* eslint-enable @tanstack/query/exhaustive-deps */

  const { data, error } = query;

  const exhaustedRef = useRef(false);
  useLayoutEffect(() => {
    exhaustedRef.current = false;
  }, [linkId, documentId, versionNumber]);

  useEffect(() => {
    if (!data) return;
    exhaustedRef.current = false;
    onUpdateEvent(data);
  }, [data]);

  useEffect(() => {
    if (!error || exhaustedRef.current) return;
    const count = queryClient.getQueryState(queryKey)?.fetchFailureCount ?? 0;
    if (count < MAX_CONSECUTIVE_FAILURES) return;
    exhaustedRef.current = true;
    onUpdateEvent("failed");
  }, [error, queryClient, queryKey]);
}
