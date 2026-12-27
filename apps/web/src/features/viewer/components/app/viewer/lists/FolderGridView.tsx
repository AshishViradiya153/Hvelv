"use client";

import * as React from "react";
import { Plural, Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Hitbox } from "@hvelv/ui/components/hitbox";
import {
  ArrowLeft,
  Download,
  FolderOpen,
  Layers,
} from "@hvelv/ui/components/icons";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import { Skeleton } from "@hvelv/ui/components/skeleton";
import { cn } from "@hvelv/ui/lib/utils";

import { CardMetaDate } from "@/components/common/CardMetaDate";
import { EmptyStateCard } from "@/components/common/EmptyStateCard";
import {
  folderHasDownloadable,
  groupViewerContentBySection,
  sortViewerEntries,
  trackRoomDocClick,
} from "@/features/datarooms";
import type {
  DataroomPreview,
  DataroomPreviewDocument,
  DataroomPreviewFolder,
  DataroomPreviewSection,
} from "@/features/datarooms/server";
import { DocumentTypeIcon } from "@/features/documents";
import { viewerDocumentUrl } from "@/features/viewer/components/app/chrome/nav/viewerHome";
import { VIEWER_CONTENT } from "@/features/viewer/components/app/chrome/nav/viewerLayout";
import { useViewerMessages } from "@/features/viewer/components/app/hooks/data/useViewerMessages";
import { warmPreviewDocViewer } from "@/features/viewer/components/app/shared/preloadViewerChunk";
import type { ViewerDataroomContentLayout } from "@/features/viewer/shared/branding/viewerBrandKit.ts";

import {
  ViewerContentTable,
  type ViewerContentEntry,
} from "./ViewerContentTable";

import "./FolderGridView.css";

const DATE_FORMAT_OPTIONS = {
  month: "short" as const,
  day: "numeric" as const,
  year: "numeric" as const,
};

export interface FolderGridViewProps {
  previewData: DataroomPreview;
  folders: DataroomPreviewFolder[];
  documents: DataroomPreviewDocument[];
  onFolderClick: (folderId: string | null) => void;
  folderStats: {
    recursiveFolderCounts: Map<string, number>;
    recursiveDocumentCounts: Map<string, number>;
    lastUpdated: Map<string, Date>;
  };
  onDownload?: ((documentId: string) => void) | undefined;
  onFolderDownload?: ((folderId: string) => void) | undefined;
  downloadDisabled?: ((id: string) => boolean) | undefined;
  linkId: string;
  viewId?: string | undefined;
  isPreview?: boolean | undefined;
  previewToken?: string | undefined;
  domain?: string | null | undefined;
  domainKey?: string | null | undefined;
  layout?: ViewerDataroomContentLayout | undefined;
  showLastUpdatedDate?: boolean | undefined;
  sections?: DataroomPreviewSection[] | undefined;
  parentId?: string | null | undefined;
  bare?: boolean | undefined;
  emptyState?: { title: string; description: string } | undefined;
  isLoading?: boolean | undefined;
}

interface DownloadButtonWrapperProps {
  children: React.ReactNode;
}

function DownloadButtonWrapper({ children }: DownloadButtonWrapperProps) {
  return (
    <div className="relative z-20 shrink-0">
      <Hitbox size="sm" position="all" radius="sm">
        {children}
      </Hitbox>
    </div>
  );
}

function EmptyFolderState({
  title,
  description,
  onBack,
  isRoot = true,
}: {
  title?: string | undefined;
  description?: string | undefined;
  onBack?: (() => void) | undefined;
  isRoot?: boolean | undefined;
}) {
  return (
    <EmptyStateCard
      icon={FolderOpen}
      title={
        title ??
        (isRoot ? (
          <Trans>Nothing here yet</Trans>
        ) : (
          <Trans>This folder is empty</Trans>
        ))
      }
      description={
        description ??
        (isRoot ? (
          <Trans>
            This data room doesn&apos;t have any visible files or folders.
          </Trans>
        ) : (
          <Trans>There are no visible files or folders here yet.</Trans>
        ))
      }
    >
      {onBack ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onBack}
          icon={<ArrowLeft className="size-4" aria-hidden />}
          text={<Trans>Back</Trans>}
        />
      ) : null}
    </EmptyStateCard>
  );
}

interface FolderCardProps {
  folder: DataroomPreviewFolder;
  itemCount: number;
  lastUpdated: Date | undefined;
  canDownload: boolean;
  onFolderClick: (folderId: string) => void;
  onDownload: (e: React.MouseEvent, folderId: string) => void;
  downloadDisabled?: ((id: string) => boolean) | undefined;
  showLastUpdatedDate?: boolean | undefined;
}

const FolderCard = React.memo(function FolderCard({
  folder,
  itemCount,
  lastUpdated,
  canDownload,
  onFolderClick,
  onDownload,
  downloadDisabled,
  showLastUpdatedDate = true,
}: FolderCardProps) {
  const { t } = useLingui();
  const isDownloading = downloadDisabled?.(folder.id) ?? false;
  const onClick = React.useCallback(
    () => onFolderClick(folder.id),
    [folder.id, onFolderClick],
  );
  const handleKeyDown = React.useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onFolderClick(folder.id);
      }
    },
    [folder.id, onFolderClick],
  );

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      className="group relative flex cursor-pointer flex-col items-center gap-2"
    >
      <div className="folder-container relative h-[120px] w-[160px] shrink-0">
        <div className="folder">
          <div className="front">
            <span className="text-[26px] font-bold">{itemCount}</span>
          </div>
          <div className="back"></div>
        </div>
      </div>
      <div className="flex w-full flex-col items-center gap-1 text-center">
        <div className="flex w-full items-start justify-between gap-1 px-1">
          <div className="flex min-h-12 min-w-0 flex-1 flex-col items-start gap-0.5 overflow-hidden text-left">
            <span className="line-clamp-2 flex items-start overflow-hidden text-sm font-medium wrap-break-word text-inherit underline-offset-3 transition-all group-hover:underline group-hover:decoration-dotted">
              {folder.name}
            </span>
            {showLastUpdatedDate && lastUpdated ? (
              <CardMetaDate
                date={lastUpdated}
                formatOptions={DATE_FORMAT_OPTIONS}
                className="text-xs text-inherit opacity-60"
              />
            ) : null}
          </div>
          {canDownload && (
            <DownloadButtonWrapper>
              <Button
                variant="ghost"
                size="icon"
                icon={<Download className="h-3 w-3" />}
                tooltip={t`Download folder`}
                disabled={isDownloading}
                onClick={(e) => onDownload(e, folder.id)}
                className="h-6 w-6 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                aria-label={t`Download folder`}
              />
            </DownloadButtonWrapper>
          )}
        </div>
      </div>
    </div>
  );
});

interface DocumentCardProps {
  doc: DataroomPreviewDocument;
  docUpdatedAt: Date;
  docType: string;
  canDownload: boolean;
  onDocumentClick: (documentUrl: string, doc: DataroomPreviewDocument) => void;
  documentUrl: string;
  onDownload: (e: React.MouseEvent, documentId: string) => void;
  downloadDisabled?: ((id: string) => boolean) | undefined;
  showLastUpdatedDate?: boolean | undefined;
}

const DocumentCard = React.memo(function DocumentCard({
  doc,
  docUpdatedAt,
  docType,
  canDownload,
  onDocumentClick,
  documentUrl,
  onDownload,
  downloadDisabled,
  showLastUpdatedDate = true,
}: DocumentCardProps) {
  const messages = useViewerMessages();
  const isDownloading = downloadDisabled?.(doc.document.id) ?? false;
  const handleKeyDown = React.useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onDocumentClick(documentUrl, doc);
      }
    },
    [onDocumentClick, documentUrl, doc],
  );

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onDocumentClick(documentUrl, doc)}
      onKeyDown={handleKeyDown}
      onPointerEnter={() => warmPreviewDocViewer(doc)}
      className="group relative flex cursor-pointer flex-col items-center gap-2 rounded-lg transition-all"
    >
      <div className="bg-muted/20 group-hover:bg-muted/40 relative flex h-[120px] w-[160px] shrink-0 items-center justify-center rounded-md transition-all group-hover:shadow-sm">
        <DocumentTypeIcon
          value={docType}
          className="h-16 w-16 transition-all group-hover:opacity-90"
        />
      </div>
      <div className="flex w-full flex-col items-center gap-1 text-center">
        <div className="flex w-full items-start justify-between gap-1 px-1">
          <div className="flex min-h-12 min-w-0 flex-1 flex-col items-start gap-0.5 overflow-hidden text-left">
            <span className="line-clamp-2 flex items-start overflow-hidden text-sm font-medium wrap-break-word text-inherit underline-offset-3 transition-colors group-hover:underline group-hover:decoration-dotted">
              {doc.document.name}
            </span>
            {showLastUpdatedDate ? (
              <CardMetaDate
                date={docUpdatedAt}
                formatOptions={DATE_FORMAT_OPTIONS}
                className="text-xs text-inherit opacity-60"
              />
            ) : null}
          </div>
          {canDownload && (
            <DownloadButtonWrapper>
              <Button
                variant="ghost"
                size="icon"
                icon={<Download className="h-3 w-3" />}
                tooltip={messages.download}
                disabled={isDownloading}
                onClick={(e) => onDownload(e, doc.document.id)}
                className="h-6 w-6 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                aria-label={messages.download}
              />
            </DownloadButtonWrapper>
          )}
        </div>
      </div>
    </div>
  );
});

function sectionGroupEntries(group: {
  folders: DataroomPreviewFolder[];
  documents: DataroomPreviewDocument[];
}): ViewerContentEntry[] {
  return sortViewerEntries([
    ...group.folders.map((folder) => ({
      type: "folder" as const,
      item: folder,
    })),
    ...group.documents.map((doc) => ({
      type: "document" as const,
      item: doc,
    })),
  ]);
}

function SectionTitle({ name }: { name: string }) {
  return (
    <div className="pb-2">
      <h2 className="text-foreground flex min-w-0 items-center gap-2 text-base font-semibold tracking-tight sm:text-lg">
        <Layers
          className="text-muted-foreground h-4 w-4 shrink-0"
          aria-hidden
        />
        <ScrollText>{name}</ScrollText>
      </h2>
    </div>
  );
}

function EmptySectionNote({ className }: { className?: string | undefined }) {
  return (
    <div
      role="status"
      className={cn(
        "border-border/70 text-muted-foreground flex h-9 w-full items-center justify-center rounded-md border border-dashed text-xs",
        className,
      )}
    >
      <Trans>Empty</Trans>
    </div>
  );
}

interface GalleryFolderMeta {
  itemCount: number;
  lastUpdated: Date | undefined;
  canDownload: boolean;
}

interface GalleryDocumentMeta {
  docUpdatedAt: Date;
  docType: string;
  fileSize: number | null;
  canDownload: boolean;
  documentUrl: string;
}

function GalleryCardSkeleton({
  showLastUpdatedDate,
}: {
  showLastUpdatedDate: boolean;
}) {
  return (
    <div
      className="relative flex cursor-pointer flex-col items-center gap-2"
      aria-hidden
    >
      <div className="bg-muted/20 relative flex h-[120px] w-[160px] shrink-0 items-center justify-center rounded-md">
        <Skeleton className="h-16 w-16 rounded-md" />
      </div>
      <div className="flex w-full flex-col items-center gap-1 text-center">
        <div className="flex w-full items-start justify-between gap-1 px-1">
          <div className="flex min-h-12 min-w-0 flex-1 flex-col items-start gap-0.5 overflow-hidden text-left">
            <Skeleton className="h-4 w-24" />
            {showLastUpdatedDate ? <Skeleton className="h-3 w-16" /> : null}
          </div>
        </div>
      </div>
    </div>
  );
}

interface FolderGalleryGridProps {
  entries: ViewerContentEntry[];
  folderMeta: (folder: DataroomPreviewFolder) => GalleryFolderMeta;
  documentMeta: (doc: DataroomPreviewDocument) => GalleryDocumentMeta;
  onFolderClick: (folderId: string) => void;
  onDocumentClick: (documentUrl: string, doc: DataroomPreviewDocument) => void;
  onFolderDownload: (e: React.MouseEvent, folderId: string) => void;
  onDocumentDownload: (e: React.MouseEvent, documentId: string) => void;
  downloadDisabled?: ((id: string) => boolean) | undefined;
  showLastUpdatedDate?: boolean | undefined;
  isLoading?: boolean | undefined;
  itemCount?: number | undefined;
}

function FolderGalleryGrid({
  entries,
  folderMeta,
  documentMeta,
  onFolderClick,
  onDocumentClick,
  onFolderDownload,
  onDocumentDownload,
  downloadDisabled,
  showLastUpdatedDate = true,
  isLoading = false,
  itemCount = 8,
}: FolderGalleryGridProps) {
  return (
    <div
      className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-4 sm:gap-5"
      aria-busy={isLoading || undefined}
    >
      {isLoading
        ? Array.from({ length: itemCount }, (_, index) => (
            <GalleryCardSkeleton
              key={`gallery-loading-${index}`}
              showLastUpdatedDate={showLastUpdatedDate}
            />
          ))
        : entries.map((combinedItem) => {
            if (combinedItem.type === "folder") {
              const folder = combinedItem.item;
              const { itemCount, lastUpdated, canDownload } =
                folderMeta(folder);
              return (
                <FolderCard
                  key={folder.id}
                  folder={folder}
                  itemCount={itemCount}
                  lastUpdated={lastUpdated}
                  canDownload={canDownload}
                  showLastUpdatedDate={showLastUpdatedDate}
                  onFolderClick={onFolderClick}
                  onDownload={onFolderDownload}
                  downloadDisabled={downloadDisabled}
                />
              );
            }
            const doc = combinedItem.item;
            const { docUpdatedAt, docType, canDownload, documentUrl } =
              documentMeta(doc);
            return (
              <DocumentCard
                key={doc.id}
                doc={doc}
                docUpdatedAt={docUpdatedAt}
                docType={docType}
                canDownload={canDownload}
                showLastUpdatedDate={showLastUpdatedDate}
                onDocumentClick={onDocumentClick}
                documentUrl={documentUrl}
                onDownload={onDocumentDownload}
                downloadDisabled={downloadDisabled}
              />
            );
          })}
    </div>
  );
}

export function FolderGridView({
  previewData,
  folders,
  documents,
  onFolderClick,
  folderStats,
  onDownload,
  onFolderDownload,
  downloadDisabled,
  linkId,
  viewId,
  isPreview,
  previewToken,
  domain,
  domainKey,
  layout = "GALLERY",
  showLastUpdatedDate = true,
  sections = [],
  parentId = null,
  bare = false,
  emptyState,
  isLoading = false,
}: FolderGridViewProps) {
  const getDocumentUrl = React.useCallback(
    (documentId: string) =>
      viewerDocumentUrl(linkId, documentId, {
        domain,
        domainKey,
        isPreview,
        previewToken,
      }),
    [domain, domainKey, linkId, isPreview, previewToken],
  );

  const handleFolderDownload = React.useCallback(
    (e: React.MouseEvent, folderId: string) => {
      e.stopPropagation();
      onFolderDownload?.(folderId);
    },
    [onFolderDownload],
  );

  const handleDocumentDownload = React.useCallback(
    (e: React.MouseEvent, documentId: string) => {
      e.stopPropagation();
      onDownload?.(documentId);
    },
    [onDownload],
  );

  const openDocument = React.useCallback(
    (documentUrl: string, doc: DataroomPreviewDocument) => {
      trackRoomDocClick({
        linkId,
        viewId,
        documentId: doc.document.id,
        isPreview,
      });
      window.open(documentUrl, "_blank", "noopener,noreferrer");
    },
    [isPreview, linkId, viewId],
  );

  const viewableDocuments = React.useMemo(
    () => documents.filter((d) => d.permissions.canView),
    [documents],
  );

  const isEmpty = folders.length === 0 && viewableDocuments.length === 0;

  const sectionGroups = React.useMemo(
    () =>
      groupViewerContentBySection({
        parentId,
        sections,
        folders,
        documents: viewableDocuments,
      }),
    [folders, parentId, sections, viewableDocuments],
  );

  const folderMeta = React.useCallback(
    (folder: DataroomPreviewFolder) => {
      const itemCount =
        (folderStats.recursiveFolderCounts.get(folder.id) || 0) +
        (folderStats.recursiveDocumentCounts.get(folder.id) || 0);
      const lastUpdated = folderStats.lastUpdated.get(folder.id);
      const canDownload =
        folder.permissions.canDownload &&
        !isPreview &&
        !!onFolderDownload &&
        folderHasDownloadable(previewData, folder.id);
      return { itemCount, lastUpdated, canDownload };
    },
    [
      folderStats.lastUpdated,
      folderStats.recursiveDocumentCounts,
      folderStats.recursiveFolderCounts,
      isPreview,
      onFolderDownload,
      previewData,
    ],
  );

  const documentMeta = React.useCallback(
    (doc: DataroomPreviewDocument) => {
      const docUpdatedAt = doc.document.versions[0]?.updatedAt || doc.createdAt;
      const docType = doc.document.versions[0]?.type || "file";
      const fileSize = doc.document.versions[0]?.fileSize ?? null;
      const canDownload =
        doc.permissions.canDownload && !isPreview && !!onDownload;
      const documentUrl = getDocumentUrl(doc.document.id);
      return { docUpdatedAt, docType, fileSize, canDownload, documentUrl };
    },
    [getDocumentUrl, isPreview, onDownload],
  );

  const tableSkeleton = (
    <ViewerContentTable
      entries={[]}
      folderMeta={folderMeta}
      documentMeta={documentMeta}
      onFolderClick={onFolderClick}
      onDocumentClick={openDocument}
      onFolderDownload={handleFolderDownload}
      onDocumentDownload={handleDocumentDownload}
      downloadDisabled={downloadDisabled}
      showLastUpdatedDate={showLastUpdatedDate}
      isLoading
    />
  );

  // At root there is nowhere to go back to, so no back target.
  const backTargetFolder = parentId
    ? previewData.folders.find((folder) => folder.id === parentId)
    : undefined;
  const handleBack = parentId
    ? () => onFolderClick(backTargetFolder?.parentId ?? null)
    : undefined;

  if (layout === "TABLE") {
    return (
      <div className={cn("space-y-8", !bare && VIEWER_CONTENT)}>
        {previewData.truncated ? (
          <div
            role="status"
            className="border-border/70 text-muted-foreground flex h-9 items-center justify-center rounded-md border border-dashed px-3 text-center text-xs"
          >
            <Trans>
              This room is too large to list fully — showing the first 10,000
              items.
            </Trans>
          </div>
        ) : null}
        {isLoading ? (
          sectionGroups.length > 0 ? (
            sectionGroups.map((group, groupIndex) => {
              const key = group.section?.id ?? `ungrouped-${groupIndex}`;
              return (
                <section key={key} className="space-y-2">
                  {group.section ? (
                    <SectionTitle name={group.section.name} />
                  ) : null}
                  {tableSkeleton}
                </section>
              );
            })
          ) : (
            tableSkeleton
          )
        ) : isEmpty ? (
          <EmptyFolderState
            title={emptyState?.title}
            description={emptyState?.description}
            onBack={handleBack}
            isRoot={parentId == null}
          />
        ) : (
          sectionGroups.map((group, groupIndex) => {
            const tableEntries: ViewerContentEntry[] =
              sectionGroupEntries(group);
            const key = group.section?.id ?? `ungrouped-${groupIndex}`;
            return (
              <section key={key} className="space-y-2">
                {group.section ? (
                  <SectionTitle name={group.section.name} />
                ) : null}
                {tableEntries.length === 0 ? (
                  group.section ? (
                    <EmptySectionNote />
                  ) : null
                ) : (
                  <ViewerContentTable
                    entries={tableEntries}
                    folderMeta={folderMeta}
                    documentMeta={documentMeta}
                    onFolderClick={onFolderClick}
                    onDocumentClick={openDocument}
                    onFolderDownload={handleFolderDownload}
                    onDocumentDownload={handleDocumentDownload}
                    downloadDisabled={downloadDisabled}
                    showLastUpdatedDate={showLastUpdatedDate}
                    folderCountLabel={(count) => (
                      <Plural value={count} one="# item" other="# items" />
                    )}
                  />
                )}
              </section>
            );
          })
        )}
      </div>
    );
  }

  const galleryGridProps = {
    folderMeta,
    documentMeta,
    onFolderClick,
    onDocumentClick: openDocument,
    onFolderDownload: handleFolderDownload,
    onDocumentDownload: handleDocumentDownload,
    downloadDisabled,
    showLastUpdatedDate,
  };

  return (
    <div
      className={cn(
        "folder-grid-container space-y-10",
        !bare && VIEWER_CONTENT,
      )}
    >
      {previewData.truncated ? (
        <div
          role="status"
          className="border-border/70 text-muted-foreground flex h-9 items-center justify-center rounded-md border border-dashed px-3 text-center text-xs"
        >
          <Trans>
            This room is too large to list fully — showing the first 10,000
            items.
          </Trans>
        </div>
      ) : null}
      {isLoading ? (
        sectionGroups.length > 0 ? (
          sectionGroups.map((group, groupIndex) => {
            const key = group.section?.id ?? `ungrouped-${groupIndex}`;
            const itemCount = group.folders.length + group.documents.length;
            return (
              <section key={key} className="space-y-6">
                {group.section ? (
                  <SectionTitle name={group.section.name} />
                ) : null}
                {itemCount > 0 ? (
                  <FolderGalleryGrid
                    {...galleryGridProps}
                    entries={[]}
                    itemCount={itemCount}
                    isLoading
                  />
                ) : group.section ? (
                  <EmptySectionNote />
                ) : null}
              </section>
            );
          })
        ) : (
          <FolderGalleryGrid {...galleryGridProps} entries={[]} isLoading />
        )
      ) : isEmpty ? (
        <EmptyFolderState
          title={emptyState?.title}
          description={emptyState?.description}
          onBack={handleBack}
          isRoot={parentId == null}
        />
      ) : (
        sectionGroups.map((group, groupIndex) => {
          const hasItems =
            group.folders.length > 0 || group.documents.length > 0;
          const key = group.section?.id ?? `ungrouped-${groupIndex}`;
          return (
            <section key={key} className="space-y-6">
              {group.section ? (
                <SectionTitle name={group.section.name} />
              ) : null}
              {hasItems ? (
                <FolderGalleryGrid
                  {...galleryGridProps}
                  entries={sectionGroupEntries(group)}
                />
              ) : group.section ? (
                <EmptySectionNote />
              ) : null}
            </section>
          );
        })
      )}
    </div>
  );
}
