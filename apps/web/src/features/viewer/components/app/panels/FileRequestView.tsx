"use client";

import * as React from "react";

import type { PlanKey } from "@hvelv/stripe/catalog";
import { Button } from "@hvelv/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@hvelv/ui/components/empty";
import { Upload } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { useIsMobile } from "@hvelv/ui/hooks/useMobile";
import { cn } from "@hvelv/ui/lib/utils";

import { useFileRequestMessages } from "@/features/sharing";
import { VIEWER_NARROW_CONTENT } from "@/features/viewer/components/app/chrome/nav/viewerLayout";
import type { LinkContext } from "@/lib/actions/linkData";

import { UploadsSurface } from "./ViewerUploads/UploadsSurface";
import { useViewerUploadsEngine } from "./ViewerUploads/useViewerUploadsEngine";

type Link = NonNullable<LinkContext["link"]>;

function ViewerUploadEmptyState({
  title,
  onUpload,
  allowFolderUpload,
  uploadDisabled,
  uploadDisabledTip,
  uploadLoading,
}: {
  title: string;
  onUpload: () => void;
  allowFolderUpload: boolean;
  uploadDisabled?: boolean | undefined;
  uploadDisabledTip?: string | undefined;
  uploadLoading?: boolean | undefined;
}) {
  const fileRequestMessages = useFileRequestMessages();
  const isMobile = useIsMobile();
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Upload className="size-6" />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>
          {uploadDisabled && uploadDisabledTip
            ? uploadDisabledTip
            : allowFolderUpload
              ? fileRequestMessages.dragDropFilesOrFolders
              : fileRequestMessages.dragDropFiles}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button
          variant="default"
          size="sm"
          onClick={onUpload}
          disabled={uploadDisabled || uploadLoading}
          loading={uploadLoading}
          icon={<Upload className="h-4 w-4" />}
          text={fileRequestMessages.upload}
          disabledTooltip={uploadDisabled ? uploadDisabledTip : undefined}
          shortcut={
            !isMobile ? (
              <KbdGroup>
                <Kbd>U</Kbd>
              </KbdGroup>
            ) : undefined
          }
        />
      </EmptyContent>
    </Empty>
  );
}

export function FileRequestView({
  link,
  organizationName = null,
  uploadPlanKey = null,
  authReady = true,
  authPending = false,
  isPreview = false,
  viewerId = null,
}: {
  link: Link;
  organizationName?: string | null | undefined;
  uploadPlanKey?: PlanKey | null | undefined;
  authReady?: boolean | undefined;
  authPending?: boolean | undefined;
  isPreview?: boolean | undefined;
  viewerId?: string | null | undefined;
}) {
  const viewerFileRequestMessages = useFileRequestMessages();
  const allowFolderUpload = Boolean(link.viewerFolderUploadEnabled);
  const uploadEnabled = authReady && !isPreview;

  const engine = useViewerUploadsEngine({
    linkId: link.id,
    initialPermissions: link.viewerManagePermissions,
    allowFolderUpload,
    uploadEnabled,
    uploadPlanKey,
    syncFolderWithUrl: true,
    viewerId,
  });

  // Preview / pre-auth: block file drops so Uppy never starts.
  React.useEffect(() => {
    if (uploadEnabled || typeof document === "undefined") return;

    const blockFileDrop = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      event.stopPropagation();
    };

    document.addEventListener("dragover", blockFileDrop);
    document.addEventListener("drop", blockFileDrop);
    return () => {
      document.removeEventListener("dragover", blockFileDrop);
      document.removeEventListener("drop", blockFileDrop);
    };
  }, [uploadEnabled]);

  const uploadTip = React.useMemo(() => {
    if (uploadEnabled) {
      return allowFolderUpload
        ? viewerFileRequestMessages.uploadFilesOrFolders
        : viewerFileRequestMessages.uploadFiles;
    }
    if (isPreview) {
      return viewerFileRequestMessages.uploadPreviewOff;
    }
    return viewerFileRequestMessages.uploadNeedAuth;
  }, [allowFolderUpload, uploadEnabled, isPreview, viewerFileRequestMessages]);

  const disabledFallback = (
    <ViewerUploadEmptyState
      title={viewerFileRequestMessages.uploadDocuments}
      onUpload={engine.onOpenUpload}
      allowFolderUpload={allowFolderUpload}
      uploadDisabled={!uploadEnabled}
      uploadDisabledTip={uploadTip}
      uploadLoading={authPending}
    />
  );

  return (
    <div
      className={cn(
        "relative flex flex-1 flex-col gap-4",
        uploadEnabled ? "min-h-0 items-stretch" : "items-center justify-center",
        "bg-background",
      )}
    >
      {uploadEnabled ? (
        <div
          className={cn(
            "flex min-h-0 w-full flex-1 flex-col",
            VIEWER_NARROW_CONTENT,
          )}
        >
          <UploadsSurface
            engine={engine}
            linkId={link.id}
            organizationName={organizationName}
            description={link.description ?? null}
            uploadLoading={authPending}
            showFolderBreadcrumb
          />
        </div>
      ) : (
        disabledFallback
      )}
    </div>
  );
}
