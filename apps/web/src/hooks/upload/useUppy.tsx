"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import ScreenCapture from "@uppy/screen-capture";

import {
  useAttachPlanFileGate,
  usePlanFileGate,
} from "@/features/billing/hooks/usePlanFileGate";
import { useActiveOrganization } from "@/features/organization/hooks/org/switcher/useActiveOrganization";
import { setupUploadValidation } from "@/lib/utils/upload/uppyLimits";
import { setupPageCount } from "@/lib/utils/upload/uppyPages";

import { UppyContext, type UppyContextValue } from "./uppyContext";
import { bindUppyOrg, createUppyInstance } from "./uppyFactory";

export type { UploadMeta, UploadBody } from "./uppyContext";

export function UppyProvider({ children }: { children: ReactNode }) {
  const { activeOrganization } = useActiveOrganization();
  const pageCountMapRef = useRef<Map<string, number | null>>(new Map());
  const [isUploadOpen, setUploadOpen] = useState(false);
  const [isUploadProgressOpen, setIsUploadProgressOpen] = useState(false);

  const planFiles = usePlanFileGate({
    organizationSlug: activeOrganization?.slug,
    enabled: Boolean(activeOrganization?.slug),
  });

  const uppy = useMemo(() => {
    return createUppyInstance();
  }, []);

  useAttachPlanFileGate(uppy, planFiles);

  const previousOrgIdRef = useRef<string | null>(null);

  useEffect(() => {
    const previousOrgId = previousOrgIdRef.current;
    const currentOrgId = activeOrganization?.id ?? null;
    if (previousOrgId && currentOrgId && previousOrgId !== currentOrgId) {
      const fileIds = Object.keys(
        (uppy.getState() as { files?: Record<string, unknown> | undefined })
          .files ?? {},
      );
      for (const fileId of fileIds) {
        uppy.removeFile(fileId);
      }
    }
    previousOrgIdRef.current = currentOrgId;
    bindUppyOrg(uppy, activeOrganization);
  }, [uppy, activeOrganization]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (!uppy.getPlugin("ScreenCapture")) {
      uppy.use(ScreenCapture);
    }

    return () => {
      uppy.getPlugin("ScreenCapture")?.uninstall();
    };
  }, [uppy]);

  useEffect(() => {
    return setupUploadValidation(uppy);
  }, [uppy]);

  useEffect(() => {
    return setupPageCount(uppy, {
      pageCountMap: pageCountMapRef.current,
    });
  }, [uppy]);

  useEffect(() => {
    const handleUploadStart = () => {
      const files = Object.values(uppy.getState().files);
      if (files.length === 0) return;
      setUploadOpen(false);
      setIsUploadProgressOpen(true);
    };

    uppy.on("upload", handleUploadStart);
    return () => {
      uppy.off("upload", handleUploadStart);
    };
  }, [uppy]);

  const openUploadModal = useMemo(
    () => () => {
      setUploadOpen(true);
    },
    [],
  );

  const closeUploadModal = useMemo(
    () => () => {
      setUploadOpen(false);
    },
    [],
  );

  const openUploadProgress = useMemo(
    () => () => {
      setIsUploadProgressOpen(true);
    },
    [],
  );

  const closeUploadProgress = useMemo(
    () => () => {
      setIsUploadProgressOpen(false);
    },
    [],
  );

  const value: UppyContextValue = useMemo(
    () => ({
      uppy,
      pageCountMapRef,
      planExtensions: planFiles.extensions,
      isUploadOpen,
      openUploadModal,
      closeUploadModal,
      isUploadProgressOpen,
      openUploadProgress,
      closeUploadProgress,
    }),
    [
      uppy,
      planFiles.extensions,
      isUploadOpen,
      openUploadModal,
      closeUploadModal,
      isUploadProgressOpen,
      openUploadProgress,
      closeUploadProgress,
    ],
  );

  return (
    <UppyContext.Provider value={value}>
      {children}
      {planFiles.LimitDialog}
    </UppyContext.Provider>
  );
}
