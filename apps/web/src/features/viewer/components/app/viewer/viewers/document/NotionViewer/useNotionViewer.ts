import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLingui } from "@lingui/react/macro";
import { skipToken, useQuery } from "@tanstack/react-query";
import type { ExtendedRecordMap } from "notion-types";

import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import { useScreenFencing } from "@/features/viewer/components/app/_hooks/useScreenFencing";
import { useViewerAppearance } from "@/features/viewer/components/app/branding";
import { useLiveViewAssetToken } from "@/features/viewer/components/app/hooks/data/download/useLiveViewAssetToken";
import { useViewerNavbar } from "@/features/viewer/components/app/hooks/nav/useViewerNavbar";
import { useFullscreen } from "@/features/viewer/hooks/zoom/useFullscreen";
import { assetTokenEpoch } from "@/features/viewer/shared/view/auth/gate/viewAssetFetcher.ts";
import { ApiRequestError } from "@/lib/api/clientErrors";
import { disabledQueryKey } from "@/lib/query/options";
import { usePageViewTracking } from "@/lib/tracking/usePageViewTracking";

import type { NotionViewerProps } from "./index";

export function useNotionViewer({
  linkId,
  documentId,
  viewId,
  viewAssetToken,
  previewToken,
  organizationId,
  dataRoomId,
  enableQA = false,
  versionNumber,
  isPreview = false,
  guards = false,
  domain,
  domainKey,
}: NotionViewerProps) {
  const { t } = useLingui();
  const [subPageId, setSubPageId] = useState<string | null>(null);
  const docKey = `${linkId}|${documentId}`;
  const [prevDocKey, setPrevDocKey] = useState(docKey);
  if (prevDocKey !== docKey) {
    setPrevDocKey(docKey);
    if (subPageId !== null) setSubPageId(null);
  }
  const [isAskOpen, setAskOpen] = useState(false);
  const navbar = useViewerNavbar({
    linkId,
    domain,
    domainKey,
    dataRoomId,
    isPreview,
    enableQA,
    onAskQuestion: () => setAskOpen(true),
  });

  const { blur, blocked } = useScreenFencing(guards);

  const viewerAppearance = useViewerAppearance();
  const isDarkMode = viewerAppearance.isDark;
  // SSR token is short-lived: follow the remint store or Notion navigation
  // starts 401ing once it expires.
  const [liveViewAssetToken] = useLiveViewAssetToken(linkId, viewAssetToken);

  const canFetchNotion = Boolean(
    (viewId && liveViewAssetToken) || previewToken,
  );

  const notionBody = useMemo(() => {
    if (!canFetchNotion) return null;
    return {
      linkId,
      documentId,
      ...(viewId ? { viewId } : {}),
      ...(liveViewAssetToken ? { assetToken: liveViewAssetToken } : {}),
      ...(previewToken ? { previewToken } : {}),
    };
  }, [
    canFetchNotion,
    linkId,
    documentId,
    viewId,
    liveViewAssetToken,
    previewToken,
  ]);

  const notionFetcher = useCallback(
    async (
      body: (typeof notionBody & { pageId?: string }) | null,
      signal: AbortSignal,
    ): Promise<{ recordMap: ExtendedRecordMap; pageId: string }> => {
      if (!body) throw new Error("Notion request is not ready");
      const response = await fetch("/api/notion/page", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal,
      });

      if (!response.ok) {
        let serverMessage: string | null = null;
        try {
          const payload: unknown = await response.json();
          const errorField =
            typeof payload === "object" &&
            payload !== null &&
            "error" in payload
              ? payload.error
              : undefined;
          serverMessage =
            typeof errorField === "object" &&
            errorField !== null &&
            "message" in errorField &&
            typeof errorField.message === "string"
              ? errorField.message
              : null;
        } catch {
          // Response was not JSON; fall through to the generic message.
        }
        const status = response.status;
        const statusText = response.statusText;
        throw new ApiRequestError({
          message:
            serverMessage ||
            t`Failed to fetch Notion page: ${status} ${statusText}`,
          status: response.status,
        });
      }

      const data: unknown = await response.json();
      return data as { recordMap: ExtendedRecordMap; pageId: string };
    },
    [t],
  );

  const mainPageKey = notionBody
    ? ([
        "fr-notion-page",
        linkId,
        documentId,
        viewId ?? "",
        assetTokenEpoch(liveViewAssetToken),
        assetTokenEpoch(previewToken),
        "main",
        notionBody,
      ] as const)
    : null;

  /* eslint-disable @tanstack/query/exhaustive-deps -- mainPageKey already includes notionBody */
  const {
    data: mainPageData,
    error: mainPageError,
    isLoading: isLoadingMainPage,
  } = useQuery<{ recordMap: ExtendedRecordMap; pageId: string }>({
    queryKey: mainPageKey
      ? mainPageKey
      : disabledQueryKey(
          "app/view/[linkId]/_components/NotionViewer/useNotionViewer:mainPageKey",
        ),
    queryFn: mainPageKey
      ? ({ signal }) => notionFetcher(notionBody, signal)
      : skipToken,
  });
  /* eslint-enable @tanstack/query/exhaustive-deps */

  const subPageKey =
    subPageId && notionBody
      ? ([
          "fr-notion-page",
          linkId,
          documentId,
          viewId ?? "",
          assetTokenEpoch(liveViewAssetToken),
          assetTokenEpoch(previewToken),
          subPageId,
          notionBody,
        ] as const)
      : null;

  /* eslint-disable @tanstack/query/exhaustive-deps -- subPageKey already includes subPageId and notionBody */
  const {
    data: subPageData,
    error: subPageError,
    isLoading: isLoadingSubPage,
  } = useQuery<{
    recordMap: ExtendedRecordMap;
    pageId: string;
  }>({
    queryKey: subPageKey
      ? subPageKey
      : disabledQueryKey(
          "app/view/[linkId]/_components/NotionViewer/useNotionViewer:subPageKey",
        ),
    queryFn:
      subPageKey && subPageId
        ? ({ signal }) =>
            notionFetcher(
              notionBody ? { ...notionBody, pageId: subPageId } : null,
              signal,
            )
        : skipToken,
  });
  /* eslint-enable @tanstack/query/exhaustive-deps */

  const recordMap = subPageId
    ? (subPageData?.recordMap ?? null)
    : (mainPageData?.recordMap ?? null);
  const error = subPageError || mainPageError;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerEl, setContainerEl] = useState<HTMLDivElement | null>(null);
  const fullscreenRef = useRef<HTMLDivElement>(null);
  const { isFullscreen, toggleFullscreen } = useFullscreen(fullscreenRef);

  const setContainerNode = useCallback((node: HTMLDivElement | null) => {
    containerRef.current = node;
    setContainerEl((prev) => (prev === node ? prev : node));
  }, []);
  // A Notion document is one page, counted once its content has loaded.
  const { updateActivity, isInactive, inactiveSince } = usePageViewTracking(
    {
      linkId,
      documentId,
      viewId,
      dataRoomId,
      versionNumber,
      isPreview,
      enabled: Boolean(recordMap),
    },
    recordMap ? 1 : 0,
    1,
  );

  // Scroll to top on open; page views are tracked by the effect below.
  useEffect(() => {
    if (mainPageData?.pageId && !subPageId) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [mainPageData, subPageId]);

  useEffect(() => {
    if (subPageData && subPageId) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [subPageData, subPageId]);

  const handleExternalLinkClick = useCallback(
    (href: string) => {
      if (!href) return;

      if (
        href.startsWith("#") ||
        href.startsWith("/") ||
        href.includes("notion.so") ||
        href.includes("notion.site")
      ) {
        return;
      }

      if (href.startsWith("http://") || href.startsWith("https://")) {
        if (linkId && viewId && documentId && organizationId && !isPreview) {
          import("@/features/viewer/components/app/shared/reliableTracking")
            .then(({ trackLinkClickReliably }) => {
              void trackLinkClickReliably({
                linkId,
                viewId,
                documentId,
                dataroomId: dataRoomId || null,
                pageNumber: 1,
                versionNumber: versionNumber ?? 1,
                href,
                redirectUrl: href,
                isPreview,
              });
            })
            .catch((error: unknown) => {
              console.warn("Failed to track link click:", error);
            });
        }
      }
    },
    [
      linkId,
      viewId,
      documentId,
      organizationId,
      dataRoomId,
      versionNumber,
      isPreview,
    ],
  );

  const trackExternalLink = useEffectEvent((href: string) => {
    handleExternalLinkClick(href);
  });

  useEffect(() => {
    if (!recordMap || !containerEl) return;

    const handleClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      const link = target.closest<HTMLAnchorElement>("a[href]");

      if (link && link.href) {
        const href = link.href;

        if (href.startsWith("#") || href.startsWith("/")) {
          return;
        }

        if (
          (href.startsWith("http://") || href.startsWith("https://")) &&
          !href.includes("notion.so") &&
          !href.includes("notion.site")
        ) {
          trackExternalLink(href);
        }
      }
    };

    containerEl.addEventListener("click", handleClick, true);

    return () => {
      containerEl.removeEventListener("click", handleClick, true);
    };
  }, [recordMap, containerEl]);

  const handleBackNavigation = useCallback(() => {
    setSubPageId(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  useKeyboardShortcut(["k"], () => {
    if (enableQA && dataRoomId && organizationId) {
      setAskOpen(true);
    }
  });

  return {
    subPageId,
    setSubPageId,
    isDarkMode,
    handleBackNavigation,
    handleExternalLinkClick,
    isFullscreen,
    toggleFullscreen,
    setContainerNode,
    fullscreenRef,
    navbar,
    blur,
    blocked,
    error,
    recordMap,
    isLoadingMainPage,
    isLoadingSubPage,
    canFetchNotion,
    isInactive,
    inactiveSince,
    updateActivity,
    isAskOpen,
    setAskOpen,
  };
}
