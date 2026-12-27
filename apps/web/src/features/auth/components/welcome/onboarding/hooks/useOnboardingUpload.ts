"use client";

import {
  startTransition,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useReducer,
  useRef,
} from "react";
import { useRouter } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import type { UploadResult } from "@uppy/core";
import ScreenCapture from "@uppy/screen-capture";
import { useTheme } from "next-themes";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { useActiveOrganizationId } from "@/features/auth/hooks/useSessionContext";
import {
  clearOnboard,
  useAttachPlanFileGate,
  usePlanFileGate,
} from "@/features/billing";
import { useDocument } from "@/features/documents";
import {
  useActiveOrganization,
  useOrganizations,
} from "@/features/organization";
import { bindUppyOrg, createUppyInstance } from "@/hooks/upload/uppyFactory";
import type { UploadBody, UploadMeta } from "@/hooks/upload/useUppy";
import { createDocument } from "@/lib/actions/doc";
import { getUploadNote } from "@/lib/constants/fileTypes";
import { decodeTusKey } from "@/lib/utils/upload/paths";
import {
  mergeRestrictions,
  setupUploadValidation,
} from "@/lib/utils/upload/uppyLimits";
import { voidCallback } from "@/lib/utils/voidCallback";

import { useMessages, useUppyLocale } from "./useMessages";

const AUTO_REDIRECT_DELAY = 10000;
const SAMPLE_FILE_PATH = "/sample/hvelv-pitchdeck.pdf";
const SAMPLE_FILE_NAME = "Hvelv-pitchdeck.pdf";
// Uppy file source identifier (technical value, not UI copy).
const LOCAL_SOURCE = "Local";

type UploadUi = {
  hasUploadedFiles: boolean;
  isUploading: boolean;
  uploadCompleted: boolean;
  uploadError: string | null;
  documentId: string | null;
  versionId: string | null;
  hasFiles: boolean;
};

type UploadAction =
  | { type: "setVersionId"; versionId: string }
  | { type: "setHasUploadedFiles"; hasUploadedFiles: boolean }
  | { type: "setUploadCompleted"; uploadCompleted: boolean }
  | { type: "setIsUploading"; isUploading: boolean }
  | { type: "setHasFiles"; hasFiles: boolean }
  | { type: "uploadFailed"; error: string }
  | { type: "dismissUploadError" }
  | { type: "documentCreated"; documentId: string }
  | { type: "fileRemoved"; hasFiles: boolean }
  | { type: "syncUppyState"; hasFiles: boolean; isUploading: boolean }
  | { type: "clear" };

function uploadReducer(state: UploadUi, action: UploadAction): UploadUi {
  switch (action.type) {
    case "setVersionId":
      return { ...state, versionId: action.versionId };
    case "setHasUploadedFiles":
      return { ...state, hasUploadedFiles: action.hasUploadedFiles };
    case "setUploadCompleted":
      return { ...state, uploadCompleted: action.uploadCompleted };
    case "setIsUploading":
      return { ...state, isUploading: action.isUploading };
    case "setHasFiles":
      return { ...state, hasFiles: action.hasFiles };
    case "uploadFailed":
      return { ...state, isUploading: false, uploadError: action.error };
    case "dismissUploadError":
      return state.uploadError ? { ...state, uploadError: null } : state;
    case "documentCreated":
      return {
        ...state,
        documentId: action.documentId,
        uploadCompleted: true,
      };
    case "fileRemoved":
      return {
        ...state,
        hasFiles: action.hasFiles,
        ...(action.hasFiles
          ? {}
          : { isUploading: false, hasUploadedFiles: false }),
      };
    case "syncUppyState":
      return {
        ...state,
        hasFiles: action.hasFiles,
        isUploading: action.isUploading,
      };
    case "clear":
      return {
        hasUploadedFiles: false,
        isUploading: false,
        uploadCompleted: false,
        uploadError: null,
        documentId: null,
        versionId: null,
        hasFiles: false,
      };
  }
}

interface OnboardingUploadOptions {
  onComplete: (documentId?: string | null) => void;
  onSkip: () => void;
  initialUploadCompleted?: boolean | undefined;
  initialDocumentId?: string | null | undefined;
}

export function useOnboardingUpload({
  onComplete,
  onSkip,
  initialUploadCompleted = false,
  initialDocumentId = null,
}: OnboardingUploadOptions) {
  const messages = useMessages();
  const uppyLocale = useUppyLocale();
  const { i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const { theme } = useTheme();
  const router = useRouter();
  const { activeOrganization } = useActiveOrganization();
  const { data: sessionOrganizationId } = useActiveOrganizationId();
  const { organizations } = useOrganizations();
  const organizationId =
    sessionOrganizationId ?? activeOrganization?.id ?? undefined;
  const orgSlug =
    organizations.find((org) => org.id === organizationId)?.slug ??
    activeOrganization?.slug;
  const [
    {
      hasUploadedFiles,
      isUploading,
      uploadCompleted,
      uploadError,
      documentId,
      versionId,
      hasFiles,
    },
    dispatch,
  ] = useReducer(uploadReducer, {
    hasUploadedFiles: initialUploadCompleted,
    isUploading: false,
    uploadCompleted: false,
    uploadError: null,
    documentId: initialDocumentId,
    versionId: null,
    hasFiles: false,
  });

  const skip = onSkip;
  const autoRedirectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const cancelledRef = useRef(false);

  const planFiles = usePlanFileGate({
    organizationSlug: orgSlug,
    enabled: Boolean(orgSlug),
  });

  const uploadNote = useMemo(
    () => getUploadNote(tr, planFiles.extensions),
    [tr, planFiles.extensions],
  );

  const clearAutoRedirect = useCallback(() => {
    if (autoRedirectTimeoutRef.current) {
      clearTimeout(autoRedirectTimeoutRef.current);
      autoRedirectTimeoutRef.current = null;
    }
  }, []);

  const redirectToDocument = useCallback(
    (docId: string) => {
      if (orgSlug) {
        clearOnboard();
        router.replace(`/organization/${orgSlug}/${docId}?createLink=true`);
      }
    },
    [orgSlug, router],
  );

  const setupAutoRedirect = useEffectEvent((docId: string) => {
    clearAutoRedirect();
    autoRedirectTimeoutRef.current = setTimeout(() => {
      redirectToDocument(docId);
    }, AUTO_REDIRECT_DELAY);
  });

  const {
    document,
    error: documentError,
    refetch: refetchDocument,
  } = useDocument({
    organizationSlug: orgSlug ?? "",
    documentId: documentId ?? "",
    enabled: !!documentId && !!orgSlug,
  });
  const uppy = useMemo(() => {
    const instance = createUppyInstance({
      restrictions: {
        ...mergeRestrictions(),
        maxNumberOfFiles: 1,
      },
      autoProceed: false,
      allowMultipleUploads: false,
      allowMultipleUploadBatches: false,
    });

    if (typeof window !== "undefined") {
      const existingPlugin = instance.getPlugin("ScreenCapture");
      if (!existingPlugin) {
        instance.use(ScreenCapture);
      }
    }

    return instance;
  }, []);

  const destroyTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (destroyTimeoutRef.current) {
      clearTimeout(destroyTimeoutRef.current);
      destroyTimeoutRef.current = null;
    }

    return () => {
      destroyTimeoutRef.current = setTimeout(() => {
        uppy.destroy();
        destroyTimeoutRef.current = null;
      }, 0);
    };
  }, [uppy]);

  useAttachPlanFileGate(uppy, planFiles);

  useEffect(() => setupUploadValidation(uppy), [uppy]);

  const uppyTheme = useMemo<"auto" | "dark" | "light">(() => {
    if (theme === "system") return "auto";
    if (theme === "dark") return "dark";
    return "light";
  }, [theme]);

  useEffect(() => {
    const nextId = document?.processing?.versionId;
    if (nextId) {
      startTransition(() => {
        dispatch({ type: "setVersionId", versionId: nextId });
      });
    }
  }, [document?.processing?.versionId]);

  useEffect(() => {
    if (!document || !documentId) return;

    if (document.processing?.failed) {
      handleProcessingFailed();
      return;
    }

    const shouldShow = document.processing?.shouldShow ?? false;
    startTransition(() => {
      dispatch({
        type: "setHasUploadedFiles",
        hasUploadedFiles: !shouldShow,
      });
    });
  }, [
    document,
    documentId,
    document?.processing?.shouldShow,
    document?.processing?.failed,
  ]);

  useEffect(() => {
    if (hasUploadedFiles && documentId) {
      const timeoutId = setTimeout(() => {
        setupAutoRedirect(documentId);
      }, 100);

      return () => {
        clearTimeout(timeoutId);
        clearAutoRedirect();
      };
    }
    return undefined;
  }, [hasUploadedFiles, documentId, clearAutoRedirect]);

  useEffect(() => {
    if (initialUploadCompleted && initialDocumentId && orgSlug) {
      startTransition(() => {
        dispatch({ type: "setUploadCompleted", uploadCompleted: true });
      });
    }
  }, [initialUploadCompleted, initialDocumentId, orgSlug]);

  useEffect(() => {
    const org = organizations.find((item) => item.id === organizationId);
    bindUppyOrg(uppy, org ?? activeOrganization ?? null);
  }, [uppy, organizations, organizationId, activeOrganization]);

  const handleUploadError = useEffectEvent((errorMessage: string) => {
    toast.error(messages.uploadFailed, {
      description: errorMessage,
    });
    startTransition(() => {
      dispatch({ type: "uploadFailed", error: errorMessage });
    });
  });

  const handleProcessingFailed = useEffectEvent(() => {
    handleUploadError(messages.failedProcessDocument);
    dispatch({ type: "setUploadCompleted", uploadCompleted: false });
  });

  const reportUploadError = useEffectEvent((error: unknown) => {
    if (cancelledRef.current) {
      cancelledRef.current = false;
      return;
    }
    handleUploadError(
      error instanceof Error && error.message.trim()
        ? error.message
        : messages.unknownError,
    );
  });

  const onUploadComplete = useEffectEvent(
    async (result: UploadResult<UploadMeta, UploadBody>) => {
      dispatch({ type: "setIsUploading", isUploading: false });

      if (!result.successful || result.successful.length === 0) {
        return;
      }

      const file = result.successful[0];
      if (!file) {
        handleUploadError(messages.noFileInUploadResult);
        return;
      }

      if (!file.uploadURL || !organizationId || !orgSlug) {
        handleUploadError(messages.missingUploadInfo);
        return;
      }

      try {
        const s3Key = decodeTusKey(file.uploadURL);
        if (!s3Key) {
          handleUploadError(messages.failedDecodeUploadUrl);
          return;
        }

        const response = await createDocument({
          name: file.name,
          key: s3Key,
          contentType: file.type,
          fileSize: file.size ?? null,
          dataRoomId: null,
          organizationId,
        });

        if (response.success && response.data.id) {
          const createdDocumentId = response.data.id;
          dispatch({ type: "documentCreated", documentId: createdDocumentId });
          onComplete(createdDocumentId);
        } else {
          handleUploadError(response.error || messages.failedCreateDocument);
        }
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : messages.unknownError;
        handleUploadError(messages.errorCreatingDocument(errorMessage));
      }
    },
  );

  const onFilesAdded = useEffectEvent(() => {
    const state = uppy.getState();
    const fileCount = Object.keys(state.files).length;
    dispatch({ type: "setHasFiles", hasFiles: fileCount > 0 });
    dispatch({ type: "dismissUploadError" });
  });

  useEffect(() => {
    const handleUploadStart = () => {
      cancelledRef.current = false;
      dispatch({ type: "setIsUploading", isUploading: true });
      dispatch({ type: "dismissUploadError" });
    };

    const handleUploadErrorEvent = (_file: unknown, error: unknown) => {
      dispatch({ type: "setIsUploading", isUploading: false });
      reportUploadError(error);
    };

    const handleFileRemoved = () => {
      const state = uppy.getState();
      const fileCount = Object.keys(state.files).length;
      dispatch({ type: "fileRemoved", hasFiles: fileCount > 0 });
    };

    const checkInitialState = () => {
      const initialState = uppy.getState();
      startTransition(() => {
        dispatch({
          type: "syncUppyState",
          hasFiles: Object.keys(initialState.files).length > 0,
          isUploading: Object.keys(initialState.currentUploads).length > 0,
        });
      });
    };

    const rafId = requestAnimationFrame(checkInitialState);

    uppy.on("upload", handleUploadStart);
    const onUploadCompleteVoid = voidCallback(onUploadComplete);
    uppy.on("complete", onUploadCompleteVoid);
    uppy.on("upload-error", handleUploadErrorEvent);
    uppy.on("files-added", onFilesAdded);
    uppy.on("file-removed", handleFileRemoved);

    return () => {
      cancelAnimationFrame(rafId);
      uppy.off("upload", handleUploadStart);
      uppy.off("complete", onUploadCompleteVoid);
      uppy.off("upload-error", handleUploadErrorEvent);
      uppy.off("files-added", onFilesAdded);
      uppy.off("file-removed", handleFileRemoved);
    };
  }, [uppy]);

  const handleSampleFile = useCallback(async () => {
    if (!organizationId) return;

    try {
      const response = await fetch(SAMPLE_FILE_PATH);
      if (!response.ok) {
        toast.error(messages.failedLoadSampleFile);
        return;
      }

      const blob = await response.blob();
      const file = new File([blob], SAMPLE_FILE_NAME, {
        type: "application/pdf",
      });

      cancelledRef.current = true;
      uppy.cancelAll();
      uppy.clear();

      uppy.addFiles([
        {
          name: file.name,
          type: file.type,
          data: file,
          source: LOCAL_SOURCE,
          meta: { organizationId },
        },
      ]);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : messages.unknownError;
      toast.error(messages.failedLoadSampleFile, {
        description: errorMessage,
      });
    }
  }, [uppy, organizationId, messages]);

  const handleClearUpload = useCallback(() => {
    cancelledRef.current = true;
    uppy.cancelAll();
    uppy.clear();
    dispatch({ type: "clear" });
  }, [uppy]);

  const handleContinue = useCallback(() => {
    clearAutoRedirect();

    if (documentId) {
      redirectToDocument(documentId);
    } else {
      onComplete(null);
    }
  }, [documentId, redirectToDocument, onComplete, clearAutoRedirect]);

  const markUploaded = useCallback(() => {
    startTransition(() => {
      dispatch({
        type: "setHasUploadedFiles",
        hasUploadedFiles: true,
      });
    });
  }, []);

  useEffect(() => {
    const autoRedirectTimeout = autoRedirectTimeoutRef;

    return () => {
      if (autoRedirectTimeout.current) {
        clearTimeout(autoRedirectTimeout.current);
        autoRedirectTimeout.current = null;
      }
    };
  }, []);

  return {
    messages,
    uppy,
    uppyLocale,
    uppyTheme,
    uploadNote,
    document,
    versionId,
    hasUploadedFiles,
    hasFiles,
    isUploading,
    uploadCompleted,
    uploadError,
    documentError,
    refetchDocument,
    LimitDialog: planFiles.LimitDialog,
    handleSampleFile,
    handleClearUpload,
    handleContinue,
    skip,
    markUploaded,
  };
}
