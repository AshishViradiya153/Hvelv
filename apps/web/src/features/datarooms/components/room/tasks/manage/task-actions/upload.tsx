"use client";

import "@/styles/uppy.css";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import dynamic from "next/dynamic";
import { useLingui } from "@lingui/react/macro";
import type { Uppy, UploadResult as UppyUploadResult } from "@uppy/core";
import { useTheme } from "next-themes";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { useAttachPlanFileGate, usePlanFileGate } from "@/features/billing";
import { DATAROOM_FOLDER_ROOT } from "@/features/sharing";
import { bindUppyOrg } from "@/hooks/upload/uppyFactory";
import type { UploadBody, UploadMeta } from "@/hooks/upload/useUppy";
import { useUppyInstance } from "@/hooks/upload/useUppyInstance";
import { createDocument } from "@/lib/actions/doc";
import { getUploadNote } from "@/lib/constants/fileTypes";
import { decodeTusKey } from "@/lib/utils/upload/paths";
import {
  mergeRestrictions,
  setupUploadValidation,
} from "@/lib/utils/upload/uppyLimits";
import { settlePageCounts, setupPageCount } from "@/lib/utils/upload/uppyPages";
import { voidCallback } from "@/lib/utils/voidCallback";

import type { UploadHandle } from "./useUploadCtl";

const Dashboard = dynamic(() => import("@uppy/react/dashboard"), {
  ssr: false,
});

type UploadOutcome = UppyUploadResult<UploadMeta, UploadBody>;

function useUppy(
  pageCountMapRef: RefObject<Map<string, number | null>>,
  onComplete: (result: UploadOutcome) => void | Promise<void>,
  organizationSlug: string,
) {
  const onCompleteRef = useRef(onComplete);
  useLayoutEffect(() => {
    onCompleteRef.current = onComplete;
  });

  const planFiles = usePlanFileGate({
    organizationSlug,
  });

  const uppy = useUppyInstance({
    restrictions: mergeRestrictions({ maxNumberOfFiles: 1 }),
    allowMultipleUploads: false,
    allowMultipleUploadBatches: false,
  });

  useAttachPlanFileGate(uppy, planFiles);

  useEffect(() => {
    const cleanup = setupUploadValidation(uppy);
    const cleanupPages = setupPageCount(uppy, {
      pageCountMap: pageCountMapRef.current,
    });
    const onUppyComplete = async (result: UploadOutcome) => {
      await settlePageCounts(
        uppy,
        (result.successful ?? []).map((f) => f.id),
      );
      void onCompleteRef.current(result);
    };
    const onUppyCompleteVoid = voidCallback(onUppyComplete);
    uppy.on("complete", onUppyCompleteVoid);
    return () => {
      cleanup();
      cleanupPages();
      uppy.off("complete", onUppyCompleteVoid);
    };
  }, [pageCountMapRef, uppy]);

  return { uppy, planFiles };
}

interface ActionUploadProps {
  organizationSlug: string;
  dataRoomId: string;
  organizationId: string;
  uploadDestination: "organization" | "dataroom";
  uploadNodeId?: string | null | undefined;
  onDocumentCreated: (doc: {
    id: string;
    name: string;
    contentType?: string | null | undefined;
  }) => void | Promise<void>;
  disabled?: boolean | undefined;
  onUploadingChange?: ((v: boolean) => void) | undefined;
  register: (handle: UploadHandle | null) => void;
}

export function ActionUpload({
  organizationSlug,
  dataRoomId,
  organizationId,
  uploadDestination,
  uploadNodeId = null,
  onDocumentCreated,
  disabled = false,
  onUploadingChange,
  register,
}: ActionUploadProps) {
  const { t, i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const { resolvedTheme } = useTheme();
  const [isUploading, setIsUploading] = useState(false);
  const pageCountMapRef = useRef<Map<string, number | null>>(new Map());
  const uppyRef = useRef<Uppy<UploadMeta, UploadBody> | null>(null);
  const onCreatedRef = useRef(onDocumentCreated);
  const isDrUpload = uploadDestination === "dataroom";
  const ctxRef = useRef({
    dataRoomId,
    isDrUpload,
    organizationId,
    uploadNodeId,
  });

  useLayoutEffect(() => {
    onCreatedRef.current = onDocumentCreated;
    ctxRef.current = { dataRoomId, isDrUpload, organizationId, uploadNodeId };
  });

  const setUploading = useCallback(
    (v: boolean) => {
      setIsUploading(v);
      onUploadingChange?.(v);
    },
    [onUploadingChange],
  );

  const onComplete = useCallback(
    async (result: UploadOutcome) => {
      const file = result.successful?.[0];
      if (!file) {
        setUploading(false);
        return;
      }

      const {
        dataRoomId: dataRoomId,
        isDrUpload: toDr,
        organizationId,
        uploadNodeId: folderId,
      } = ctxRef.current;

      try {
        const s3Key = decodeTusKey(file.uploadURL ?? "");
        if (!s3Key) {
          toast.error(t`Upload completed but file key was missing`);
          return;
        }

        const isRoot = folderId === DATAROOM_FOLDER_ROOT || folderId === null;
        const response = await createDocument({
          name: file.name,
          key: s3Key,
          contentType: file.type,
          fileSize: file.size ?? null,
          numPages: (() => {
            const n = pageCountMapRef.current.get(file.id);
            return typeof n === "number" ? n : undefined;
          })(),
          dataRoomId: toDr ? dataRoomId : null,
          roomTargetFolderId: toDr ? (isRoot ? null : folderId) : undefined,
          isRoomRootUpload: toDr ? isRoot : false,
          organizationId,
        });

        if (!response.success) {
          toast.error(t`Failed to save uploaded file`, {
            description: response.error,
          });
          return;
        }

        await onCreatedRef.current({
          id: response.data.id,
          name: response.data.name,
          contentType: file.type,
        });
        uppyRef.current?.cancelAll();
      } catch (error) {
        console.error("Task action upload error:", error);
        toast.error(t`Failed to save uploaded file`);
      } finally {
        setUploading(false);
      }
    },
    [setUploading, t],
  );

  const { uppy, planFiles } = useUppy(
    pageCountMapRef,
    onComplete,
    organizationSlug,
  );
  useLayoutEffect(() => {
    uppyRef.current = uppy;
  }, [uppy]);

  const uploadNote = useMemo(
    () => getUploadNote(tr, planFiles.extensions),
    [tr, planFiles.extensions],
  );

  const start = useCallback(async () => {
    if (!organizationId) {
      toast.error(t`Organization context is missing`);
      return;
    }
    const n = Object.keys(uppy.getState().files).length;
    if (n === 0) {
      toast.error(t`Select a file to upload`);
      return;
    }
    setUploading(true);
    bindUppyOrg(uppy, {
      id: organizationId,
      slug: organizationSlug,
    });
    try {
      await uppy.upload();
    } catch (error) {
      setUploading(false);
      console.error("Upload error:", error);
      toast.error(t`Upload failed`);
    }
  }, [organizationId, organizationSlug, setUploading, t, uppy]);

  const startRef = useRef(start);
  useLayoutEffect(() => {
    startRef.current = start;
  });

  useEffect(() => {
    register({ startUpload: () => void startRef.current() });
    return () => register(null);
  }, [register]);

  return (
    <div className="overflow-hidden rounded-lg border">
      <Dashboard
        uppy={uppy}
        theme={resolvedTheme === "dark" ? "dark" : "light"}
        height={200}
        proudlyDisplayPoweredByUppy={false}
        disableThumbnailGenerator
        hideUploadButton
        disabled={disabled || isUploading}
        note={uploadNote}
      />
      {planFiles.LimitDialog}
    </div>
  );
}
