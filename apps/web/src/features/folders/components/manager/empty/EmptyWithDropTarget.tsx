"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Card, CardContent } from "@hvelv/ui/components/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@hvelv/ui/components/empty";
import { FolderOpen } from "@hvelv/ui/components/icons";

import { useDocCapGate } from "@/features/billing";
import { CreateSectionButton, LazyUploadSplitButton } from "@/features/content";
import { CreateFolderButton } from "@/features/folders/components/CreateFolderButton";
import type { ContentFilter } from "@/lib/constants";
import type { ContentCtx } from "@/lib/constants/content";

import { useAddFolderToTree } from "../tree/useAddFolderToTree";

interface EmptyWithDropTargetProps {
  folderId?: string | undefined;
  organizationSlug: string;
  context?: ContentCtx | undefined;
  activeFilter: ContentFilter;
  space?: "library" | "personal" | undefined;
  readOnly?: boolean | undefined;
}

export function EmptyWithDropTarget({
  folderId,
  organizationSlug,
  context,
  activeFilter,
  space = "library",
  readOnly = false,
}: EmptyWithDropTargetProps) {
  const { t } = useLingui();
  const isDataroom = context?.type === "dataroom";
  const isPersonal = space === "personal";
  const dataRoomId =
    context?.type === "dataroom" ? context.dataroomId : undefined;
  const docCap = useDocCapGate({
    organizationSlug,
    dataRoomId,
    enabled: Boolean(organizationSlug) && !readOnly,
  });

  const description = !folderId
    ? isPersonal
      ? t`Upload a document or folder to get started. Personal documents stay private to you.`
      : isDataroom
        ? t`Add folders or documents to this dataroom to get started.`
        : t`Create a folder or upload a document to get started.`
    : t`This folder is empty.`;

  const handleFolderSuccess = useAddFolderToTree();

  return (
    <Card className="bg-card flex h-full w-full flex-1 flex-col gap-0 rounded-md border py-0 shadow-sm transition-colors">
      <CardContent className="flex min-h-0 flex-1 items-center justify-center p-6 md:p-10">
        <Empty className="border-0 p-0">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FolderOpen className="text-muted-foreground h-6 w-6" />
            </EmptyMedia>
            <EmptyTitle>
              <Trans>No content found</Trans>
            </EmptyTitle>
            <EmptyDescription>{description}</EmptyDescription>
          </EmptyHeader>
          {readOnly ? null : (
            <EmptyContent>
              <div className="flex flex-col items-center gap-4">
                <p className="text-muted-foreground text-sm">
                  <Trans>Drag and drop files or folders here, or</Trans>
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {isDataroom && dataRoomId ? (
                    <>
                      <CreateSectionButton
                        organizationSlug={organizationSlug}
                        dataRoomId={dataRoomId}
                        parentFolderId={folderId ?? null}
                        tooltip={t`Add Section`}
                      />
                      <CreateFolderButton
                        organizationSlug={organizationSlug}
                        parentFolderId={folderId ?? null}
                        activeFilter="organization"
                        dataRoomId={dataRoomId}
                        onSuccess={handleFolderSuccess}
                        tooltip={t`Create Folder`}
                        ariaLabel={t`Create Folder`}
                      />
                    </>
                  ) : (
                    <CreateFolderButton
                      organizationSlug={organizationSlug}
                      parentFolderId={folderId ?? null}
                      activeFilter={activeFilter}
                      space={space}
                      tooltip={t`Create Folder`}
                      ariaLabel={t`Create Folder`}
                    />
                  )}
                  <LazyUploadSplitButton
                    guard={docCap.guard}
                    dataReady={docCap.dataReady}
                    atCapacity={docCap.atCapacity}
                    LimitDialog={docCap.LimitDialog}
                    organizationSlug={organizationSlug}
                    dataRoomId={dataRoomId}
                    folderId={folderId ?? null}
                    showAutoUnzip={!isPersonal}
                  />
                </div>
              </div>
            </EmptyContent>
          )}
        </Empty>
      </CardContent>
    </Card>
  );
}
