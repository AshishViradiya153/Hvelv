"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { FolderPlus, Upload } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { useIsMobile } from "@hvelv/ui/hooks/useMobile";

import { TableEmptyState } from "@/components/common/tableEmptyState";
import { formatOrgDisplayName } from "@/features/organization";
import { useFileRequestMessages } from "@/features/sharing";

export function MyUploadsEmpty({
  onUpload,
  uploadLoading,
  query,
  onClearQuery,
  allowFolderUpload = false,
  onNewFolder,
  folderName = null,
  isInFolder = false,
  organizationName = null,
}: {
  onUpload: () => void;
  uploadLoading?: boolean | undefined;
  query?: string | undefined;
  onClearQuery?: (() => void) | undefined;
  allowFolderUpload?: boolean | undefined;
  onNewFolder?: (() => void) | undefined;
  folderName?: string | null | undefined;
  isInFolder?: boolean | undefined;
  organizationName?: string | null | undefined;
}) {
  const { t } = useLingui();
  const fileRequestMessages = useFileRequestMessages();
  const isMobile = useIsMobile();
  const activeQuery = (query ?? "").trim();
  const searchQuery = activeQuery.slice(0, 60);

  if (activeQuery) {
    return (
      <TableEmptyState
        icon={Upload}
        title={<Trans>No results for “{searchQuery}”</Trans>}
        description={
          <Trans>Try a different search or clear it to see all uploads.</Trans>
        }
        actions={
          onClearQuery ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={onClearQuery}
              text={<Trans>Clear search</Trans>}
            />
          ) : undefined
        }
      />
    );
  }

  const trimmedFolderName = folderName?.trim() || null;
  const requesterName = formatOrgDisplayName(organizationName);
  const scopeSentence = requesterName ? (
    <Trans>
      Files you upload with this email will show up here. Only {requesterName}{" "}
      can access them.
    </Trans>
  ) : (
    <Trans>Files you upload with this email will show up here.</Trans>
  );
  const title = isInFolder ? (
    <Trans>This folder is empty</Trans>
  ) : (
    <Trans>No uploads yet</Trans>
  );
  const description =
    isInFolder && trimmedFolderName ? (
      <Trans>
        “{trimmedFolderName}” is empty. Files you upload here will show up in
        this folder.
      </Trans>
    ) : isInFolder ? (
      <Trans>
        This folder is empty. Files you upload here will show up here.
      </Trans>
    ) : (
      scopeSentence
    );

  const dropHint = allowFolderUpload ? (
    <Trans>Drag and drop files or folders here, or</Trans>
  ) : (
    <Trans>Drag and drop files here, or</Trans>
  );

  const actions = (
    <>
      {allowFolderUpload && onNewFolder ? (
        <Button
          variant="outline"
          size="sm"
          onClick={onNewFolder}
          disabled={uploadLoading}
          icon={<FolderPlus className="h-4 w-4" />}
          text={t`New folder`}
          tooltip={t`Create folder`}
        />
      ) : null}
      <Button
        variant="default"
        size="sm"
        onClick={onUpload}
        disabled={uploadLoading}
        loading={uploadLoading}
        icon={<Upload className="h-4 w-4" />}
        text={fileRequestMessages.upload}
        shortcut={
          !isMobile ? (
            <KbdGroup>
              <Kbd>U</Kbd>
            </KbdGroup>
          ) : undefined
        }
      />
    </>
  );

  return (
    <TableEmptyState
      icon={Upload}
      title={title}
      description={
        <span className="flex flex-col items-center gap-2">
          <span>{description}</span>
          <span className="text-muted-foreground text-sm">{dropHint}</span>
        </span>
      }
      actions={actions}
    />
  );
}
