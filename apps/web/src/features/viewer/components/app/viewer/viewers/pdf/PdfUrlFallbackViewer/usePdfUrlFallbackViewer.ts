"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
} from "react";
import type { DocumentProps, PageProps } from "react-pdf";
import type { OnItemClickArgs } from "react-pdf/dist/shared/types.js";

import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";
import { useMediaQuery } from "@hvelv/ui/hooks/useMediaQuery";
import { getPdfOptions, getPdfWorkerUrl } from "@hvelv/ui/lib/pdfjsAssets";

import { useScreenFencing } from "@/features/viewer/components/app/_hooks/useScreenFencing";
import { buildZoomFullscreenToolbar } from "@/features/viewer/components/app/chrome/nav/viewerNavbarActions";
import { useViewerDownload } from "@/features/viewer/components/app/hooks/data/download/useViewerDownload";
import { useViewerNavbar } from "@/features/viewer/components/app/hooks/nav/useViewerNavbar";
import { useZoom } from "@/features/viewer/components/app/hooks/nav/useZoom";
import { usePdfPageNumber } from "@/features/viewer/hooks/pdf/usePdfPageNumber";
import { useCtrlWheelZoom } from "@/features/viewer/hooks/zoom/useCtrlWheelZoom";
import { useDragToPan } from "@/features/viewer/hooks/zoom/useDragToPan";
import { useFullscreen } from "@/features/viewer/hooks/zoom/useFullscreen";
import { usePageViewTracking } from "@/lib/tracking/usePageViewTracking";

import type { PdfUrlFallbackViewerProps } from "./index";
import { getPdfDocumentPageCount } from "./pdfDocumentPageCount";

const LARGE_SCREEN_QUERY = "(min-width: 768px)";

export function isPasswordRelatedLoadError(
  error: Error | null | undefined,
): boolean {
  if (!error) return false;
  return (
    error.name === "PasswordException" ||
    (typeof error.message === "string" &&
      error.message.toLowerCase().includes("password"))
  );
}

export function usePdfUrlFallbackViewer({
  linkId,
  documentId,
  totalPagesHint,
  allowDownload = false,
  guards = false,
  viewId,
  viewAssetToken,
  dataRoomId,
  versionNumber,
  isPreview = false,
  domain,
  domainKey,
}: PdfUrlFallbackViewerProps) {
  const navbar = useViewerNavbar({
    linkId,
    domain,
    domainKey,
    dataRoomId,
    isPreview,
    includeAskQuestion: false,
  });
  const { messages } = navbar;

  const isLargeScreen = useMediaQuery(LARGE_SCREEN_QUERY);

  const fullscreenRef = useRef<HTMLDivElement | null>(null);
  const { isFullscreen, toggleFullscreen } = useFullscreen(fullscreenRef);

  const containerRef = useRef<HTMLDivElement | null>(null);

  const { blur, blocked } = useScreenFencing(guards);

  const {
    zoom,
    setZoom,
    zoomRef,
    zoomIn,
    zoomOut,
    ZOOM_MIN,
    ZOOM_MAX,
    cmdKey,
  } = useZoom({ defaultZoom: 1, minZoom: 0.5, maxZoom: 3 });

  const [Document, setDocument] = useState<ComponentType<DocumentProps> | null>(
    null,
  );
  const [Page, setPage] = useState<ComponentType<PageProps> | null>(null);
  const [isComponentsLoaded, setIsComponentsLoaded] = useState(false);
  const [passwordState, setPdfPasswordState] = useState<{
    password: string | undefined;
  }>({ password: undefined });
  const passwordResolverRef = useRef<((password: string) => void) | null>(null);
  const [passwordPrompt, setPasswordPrompt] = useState<{
    isOpen: boolean;
    reason: "required" | "incorrect";
    id: number;
  }>({ isOpen: false, reason: "required", id: 0 });
  const [passwordDismissed, setPasswordDismissed] = useState(false);
  const pdfRef = useRef<unknown>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    let cancelled = false;

    const loadPdfComponents = async () => {
      try {
        const {
          Document: DocumentComponent,
          Page: PageComponent,
          pdfjs,
        } = await import("react-pdf");

        pdfjs.GlobalWorkerOptions.workerSrc = getPdfWorkerUrl();

        if (cancelled) return;

        setDocument(() => DocumentComponent);
        setPage(() => PageComponent);
        setIsComponentsLoaded(true);
      } catch (err) {
        if (!cancelled) {
          console.error(
            "[PdfUrlFallbackViewer] Failed to load PDF components",
            err,
          );
        }
      }
    };

    void loadPdfComponents();

    return () => {
      cancelled = true;
    };
  }, []);

  const {
    totalPages,
    currentPage,
    isLoading,
    error,
    nextPage,
    previousPage,
    hasNextPage,
    hasPreviousPage,
    setCurrentPage,
    setTotalPages,
    setIsLoading,
    setError,
  } = usePdfPageNumber();

  const documentOptions = useMemo(
    () => ({
      ...getPdfOptions(),
      password: passwordState.password,
    }),
    [passwordState],
  );

  const isFatalLoadError = Boolean(error && !isPasswordRelatedLoadError(error));

  const onDocumentLoadStart = useCallback(() => {
    pdfRef.current = null;
    setTotalPages(null);
    setError(null);
    setPasswordDismissed(false);
    setIsLoading(true);
  }, [setError, setIsLoading, setTotalPages]);

  const onDocumentLoadSuccess = useCallback(
    (pdf: unknown) => {
      const pageCount = getPdfDocumentPageCount(pdf);
      if (pageCount === null) {
        setError(new Error("PDF did not report a valid page count"));
        setIsLoading(false);
        return;
      }
      pdfRef.current = pdf;
      setTotalPages(pageCount);
      setError(null);
      setIsLoading(false);
    },
    [setError, setIsLoading, setTotalPages],
  );

  const onDocumentLoadError = useCallback(
    (loadError: Error) => {
      pdfRef.current = null;
      setTotalPages(null);
      setError(loadError);
      setIsLoading(false);
      if (isPasswordRelatedLoadError(loadError)) {
        passwordResolverRef.current = null;
        setPasswordPrompt((prompt) => ({ ...prompt, isOpen: false }));
        setPasswordDismissed(true);
      }
    },
    [setError, setIsLoading, setTotalPages],
  );

  const onItemClick = ({ pageNumber }: OnItemClickArgs) => {
    if (pageNumber && pageNumber >= 1 && pageNumber <= (totalPages || 0)) {
      setCurrentPage(pageNumber);
    }
  };

  const handlePassword = useCallback(
    (updatePassword: (password: string) => void, reason: number) => {
      passwordResolverRef.current = updatePassword;
      setPasswordPrompt((prompt) => ({
        isOpen: true,
        reason: reason === 2 ? "incorrect" : "required",
        id: prompt.id + 1,
      }));
    },
    [],
  );

  const submitPassword = useCallback((password: string) => {
    if (!password) return;
    passwordResolverRef.current?.(password);
    passwordResolverRef.current = null;
    setPdfPasswordState({ password });
    setPasswordDismissed(false);
    setPasswordPrompt((prompt) => ({ ...prompt, isOpen: false }));
  }, []);

  const cancelPassword = useCallback(() => {
    passwordResolverRef.current = null;
    setPasswordPrompt((prompt) => ({ ...prompt, isOpen: false }));
    setPasswordDismissed(true);
    setIsLoading(false);
    setError(null);
  }, [setError, setIsLoading]);

  const retryPassword = useCallback(() => {
    passwordResolverRef.current = null;
    setPasswordDismissed(false);
    setPdfPasswordState({ password: undefined });
  }, []);

  const passwordPromptMessage =
    passwordPrompt.reason === "incorrect"
      ? messages.incorrectPasswordTryAgain
      : messages.passwordRequired;

  const { isInactive, inactiveSince, updateActivity } = usePageViewTracking(
    {
      linkId,
      documentId,
      viewId,
      dataRoomId,
      versionNumber,
      isPreview,
      enabled: !isLoading && Boolean(totalPages),
    },
    currentPage,
    totalPages || undefined,
  );

  const handleZoomIn = useCallback(() => {
    zoomIn();
  }, [zoomIn]);

  const handleZoomOut = useCallback(() => {
    zoomOut();
  }, [zoomOut]);

  const handleZoomReset = useCallback(() => {
    setZoom(1);
    zoomRef.current = 1;
  }, [setZoom, zoomRef]);

  useCtrlWheelZoom({
    containerRef,
    zoomRef,
    setZoom,
    zoomMin: ZOOM_MIN,
    zoomMax: ZOOM_MAX,
    rebindKey: `${isComponentsLoaded}:${isLoading}:${isFatalLoadError}`,
  });

  useDragToPan({
    containerRef,
    zoom,
    zoomRef,
    minZoomToEnable: 1,
    rebindKey:
      isComponentsLoaded && !isLoading && !isFatalLoadError ? "viewer" : "wait",
  });

  const handlePreviousPage = useCallback(() => {
    if (!hasPreviousPage) return;
    previousPage();
  }, [hasPreviousPage, previousPage]);

  const handleNextPage = useCallback(() => {
    if (!hasNextPage) return;
    nextPage();
  }, [hasNextPage, nextPage]);

  useKeyboardShortcut(["arrowleft", "arrowup"], () => handlePreviousPage(), {
    enabled: true,
  });
  useKeyboardShortcut(["arrowright", "arrowdown"], () => handleNextPage(), {
    enabled: true,
  });
  useKeyboardShortcut(["+", "="], () => {
    if (zoom < ZOOM_MAX) handleZoomIn();
  });
  useKeyboardShortcut("-", () => {
    if (zoom > ZOOM_MIN) handleZoomOut();
  });
  useKeyboardShortcut("0", () => {
    handleZoomReset();
  });

  const { handleDownload, isDownloading } = useViewerDownload({
    linkId,
    viewId,
    viewAssetToken,
    documentId,
    allowDownload,
    isPreview,
    messages: {
      loading: messages.downloadingPdf,
      success: messages.pdfDownloaded,
      error: messages.failedDownloadPdf,
    },
  });

  const headerActions = useMemo(
    () =>
      buildZoomFullscreenToolbar({
        zoomIn: handleZoomIn,
        zoomOut: handleZoomOut,
        zoom,
        zoomMin: ZOOM_MIN,
        zoomMax: ZOOM_MAX,
        cmdKey,
        isFullscreen,
        onToggleFullscreen: () => {
          void toggleFullscreen();
        },
        messages,
        allowDownload: Boolean(allowDownload && viewId && documentId),
        onDownload: handleDownload,
        isDownloading: isDownloading(),
      }),
    [
      handleZoomIn,
      handleZoomOut,
      zoom,
      ZOOM_MIN,
      ZOOM_MAX,
      cmdKey,
      isFullscreen,
      messages,
      allowDownload,
      viewId,
      documentId,
      isDownloading,
      handleDownload,
      toggleFullscreen,
    ],
  );

  const effectiveTotalPages = totalPages || totalPagesHint || 1;

  return {
    navbar,
    messages,
    isLargeScreen,
    fullscreenRef,
    isFullscreen,
    containerRef,
    blur,
    blocked,
    Document,
    Page,
    isComponentsLoaded,
    documentOptions,
    handlePassword,
    passwordPrompt,
    passwordPromptMessage,
    passwordDismissed,
    submitPassword,
    cancelPassword,
    retryPassword,
    onDocumentLoadStart,
    onDocumentLoadSuccess,
    onDocumentLoadError,
    onItemClick,
    totalPages,
    currentPage,
    isLoading,
    error,
    handlePreviousPage,
    handleNextPage,
    zoom,
    headerActions,
    effectiveTotalPages,
    isInactive,
    inactiveSince,
    updateActivity,
  };
}
