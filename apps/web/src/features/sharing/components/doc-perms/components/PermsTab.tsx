"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { TableSectionHeader } from "@hvelv/ui/components/dataTable/sectionHeader";
import { Database, Link2, LockerIcon, Users } from "@hvelv/ui/components/icons";
import {
  ResizableSheetContent,
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@hvelv/ui/components/sheet";
import { cn } from "@hvelv/ui/lib/utils";

import {
  PermsNotInRoom,
  PermsPickRoom,
} from "@/components/common/dataTableEmptyStates";
import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import { useResetPageBeyondCount } from "@/features/content";
import { AddToRoomDialog } from "@/features/datarooms";
import { LinkPermissionsSidebar } from "@/features/links";
import usePerms from "@/features/sharing/hooks/access/usePerms";
import {
  parsePermsPage,
  PERMS_GROUPS_PAGE,
  PERMS_LINKS_PAGE,
} from "@/features/sharing/shared/permissions/permsParams.ts";
import { useSearchQueryString } from "@/hooks/layout/useRouteConfig";
import { getOrgDocDetailUrl } from "@/lib/utils/routes/orgDocumentsRoutes";

import { usePermSaves } from "../hooks/usePermSaves";
import { GroupsTable } from "./GroupsTable";
import { PermLinksTable } from "./PermLinksTable";
import { PermsReviewBanner } from "./PermsReviewBanner";
import { RoomSelect } from "./RoomSelect";

interface PermsTabProps {
  organizationSlug: string;
  organizationId: string;
  documentId: string;
  documentName: string;
  downloadOnly: boolean;
  roomScopeId?: string | undefined;
}

export function PermsTab({
  organizationSlug,
  organizationId,
  documentId,
  documentName,
  downloadOnly,
  roomScopeId,
}: PermsTabProps) {
  const { t } = useLingui();
  const router = useRouter();
  const search = useSearchQueryString();
  const searchParams = useMemo(() => new URLSearchParams(search), [search]);
  const dataroomIdFromUrl =
    roomScopeId || searchParams.get("dataroomId")?.trim() || undefined;
  const pagination = parsePermsPage(searchParams);

  const [isAddRoomOpen, setAddRoomOpen] = useState(false);

  const { matrix, isPending, isFetching, error, refetch } = usePerms({
    organizationSlug,
    organizationId,
    documentId,
    dataroomId: dataroomIdFromUrl,
    linksPage: pagination.linksPage,
    linksPerPage: pagination.linksPerPage,
    groupsPage: pagination.groupsPage,
    groupsPerPage: pagination.groupsPerPage,
    enabled: true,
  });

  const {
    savingLinkId,
    savingGroupId,
    saveLinkPermission,
    saveGroupPermission,
  } = usePermSaves(documentId, organizationId, refetch, organizationSlug);
  const [permissionsLink, setPermissionsLink] = useState<{
    id: string;
    dataRoomId: string;
  } | null>(null);

  const setLinksPage = useCallback(
    (nextPage: number) => {
      const params = new URLSearchParams(search);
      params.set(PERMS_LINKS_PAGE, String(nextPage));
      router.replace(
        `${getOrgDocDetailUrl(organizationSlug, documentId)}?${params.toString()}`,
        { scroll: false },
      );
    },
    [documentId, organizationSlug, router, search],
  );
  const setGroupsPage = useCallback(
    (nextPage: number) => {
      const params = new URLSearchParams(search);
      params.set(PERMS_GROUPS_PAGE, String(nextPage));
      router.replace(
        `${getOrgDocDetailUrl(organizationSlug, documentId)}?${params.toString()}`,
        { scroll: false },
      );
    },
    [documentId, organizationSlug, router, search],
  );
  useResetPageBeyondCount(
    pagination.linksPage,
    matrix?.linksPagination.pageCount ?? pagination.linksPage,
    setLinksPage,
    undefined,
    { enabled: !isPending && Boolean(matrix) },
  );
  useResetPageBeyondCount(
    pagination.groupsPage,
    matrix?.groupsPagination.pageCount ?? pagination.groupsPage,
    setGroupsPage,
    undefined,
    { enabled: !isPending && Boolean(matrix) },
  );

  const selectedDataroomId = matrix?.selectedDataroomId ?? null;
  const datarooms = roomScopeId
    ? (matrix?.datarooms ?? []).filter((room) => room.id === roomScopeId)
    : (matrix?.datarooms ?? []);
  const needsDataroomPick = datarooms.length > 1 && !selectedDataroomId;

  const setDataroomScope = useCallback(
    (dataroomId: string) => {
      if (roomScopeId) return;
      const params = new URLSearchParams(search);
      params.set("tab", "permissions");
      params.set("dataroomId", dataroomId);
      params.delete(PERMS_LINKS_PAGE);
      params.delete(PERMS_GROUPS_PAGE);
      router.replace(
        `${getOrgDocDetailUrl(organizationSlug, documentId)}?${params.toString()}`,
      );
    },
    [documentId, organizationSlug, router, roomScopeId, search],
  );

  const openLinkPermissions = useCallback(
    (linkId: string) => {
      if (!selectedDataroomId) return;
      setPermissionsLink({ id: linkId, dataRoomId: selectedDataroomId });
    },
    [selectedDataroomId],
  );

  const downloadOnlyBanner = downloadOnly ? (
    <div className="bg-muted/50 border-border rounded-md border px-4 py-3 text-sm">
      <Trans>
        This is a download-only document. Viewers can always download it;
        permission toggles below do not restrict download.
      </Trans>
    </div>
  ) : null;

  const selectedDataroomName =
    matrix?.dataroom?.name ??
    datarooms.find((dataroom) => dataroom.id === selectedDataroomId)?.name;

  const roomChrome = (
    <>
      {downloadOnlyBanner}

      <div className="flex flex-row items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <LockerIcon className="text-muted-foreground h-4 w-4 shrink-0" />
          <div className="min-w-0">
            <p className="text-foreground text-sm font-medium">
              <Trans>Dataroom</Trans>
            </p>
            <p className="text-muted-foreground truncate text-xs">
              {needsDataroomPick ? (
                <Trans>Select which dataroom to manage</Trans>
              ) : selectedDataroomName ? (
                selectedDataroomName
              ) : (
                <Trans>Manage link and group permissions</Trans>
              )}
            </p>
          </div>
        </div>
        <RoomSelect
          datarooms={datarooms}
          value={selectedDataroomId}
          disabled={Boolean(roomScopeId) || datarooms.length <= 1}
          onValueChange={setDataroomScope}
        />
      </div>
    </>
  );

  if (!isPending && !error && (!matrix || datarooms.length === 0)) {
    return (
      <>
        <PermsNotInRoom
          actions={
            <Button
              variant="default"
              text={t`Add to dataroom`}
              icon={<Database className="h-4 w-4" />}
              onClick={() => setAddRoomOpen(true)}
            />
          }
        />
        <AddToRoomDialog
          isOpen={isAddRoomOpen}
          onClose={() => setAddRoomOpen(false)}
          organizationId={organizationId}
          organizationSlug={organizationSlug}
          items={{
            documents: [{ id: documentId, name: documentName }],
          }}
          onSuccess={() => {
            void refetch();
          }}
        />
      </>
    );
  }

  const linksPagination = matrix?.linksPagination;
  const groupsPagination = matrix?.groupsPagination;

  return (
    <div className="space-y-6">
      {roomChrome}
      {error ? (
        <DataTableErrorBanner
          error={error}
          hasRows={Boolean(matrix)}
          fallback={t`Permissions could not be loaded.`}
          onRetry={() => void refetch()}
        />
      ) : null}

      {needsDataroomPick ? (
        <PermsPickRoom />
      ) : (
        <div className="space-y-6">
          {matrix?.review && selectedDataroomId ? (
            <PermsReviewBanner
              organizationId={organizationId}
              organizationSlug={organizationSlug}
              dataRoomId={selectedDataroomId}
              documentId={documentId}
              state={matrix.review.state}
              taskSubmission={matrix.review.taskSubmission}
              onShared={refetch}
            />
          ) : null}
          <div>
            <TableSectionHeader
              icon={Link2}
              title={t`Dataroom links`}
              count={
                linksPagination && linksPagination.total > 0
                  ? linksPagination.total
                  : undefined
              }
              countSkeleton={isPending && !matrix}
            />
            <PermLinksTable
              links={matrix?.links ?? []}
              pageCount={Math.max(linksPagination?.pageCount ?? 1, 1)}
              perPage={linksPagination?.perPage ?? 10}
              isLoading={isPending && !matrix}
              isFetching={isFetching}
              error={error}
              downloadOnly={downloadOnly}
              savingLinkId={savingLinkId}
              selectedDataroomId={selectedDataroomId}
              organizationSlug={organizationSlug}
              className={cn(isFetching && "opacity-70")}
              onSaveLinkPermission={(linkId, flags) => {
                void saveLinkPermission(linkId, flags);
              }}
              onOpenLinkPermissions={openLinkPermissions}
            />
          </div>

          <div>
            <TableSectionHeader
              icon={Users}
              title={t`Group defaults`}
              count={
                groupsPagination && groupsPagination.total > 0
                  ? groupsPagination.total
                  : undefined
              }
              countSkeleton={isPending && !matrix}
            />
            <GroupsTable
              groups={matrix?.groups ?? []}
              pageCount={Math.max(groupsPagination?.pageCount ?? 1, 1)}
              perPage={groupsPagination?.perPage ?? 10}
              isLoading={isPending && !matrix}
              isFetching={isFetching}
              error={error}
              downloadOnly={downloadOnly}
              savingGroupId={savingGroupId}
              organizationSlug={organizationSlug}
              selectedDataroomId={selectedDataroomId}
              className={cn(isFetching && "opacity-70")}
              onSaveGroupPermission={(groupId, flags) => {
                void saveGroupPermission(groupId, flags);
              }}
            />
          </div>
        </div>
      )}

      {permissionsLink && selectedDataroomId && (
        <Sheet
          open
          onOpenChange={(open) => {
            if (!open) setPermissionsLink(null);
          }}
        >
          <ResizableSheetContent
            side="right"
            storageKey="link-permissions-sheet-width"
            defaultWidth={720}
            minWidth={420}
            className="flex flex-col gap-4"
          >
            <SheetHeader>
              <SheetTitle>{t`Link permissions`}</SheetTitle>
              <SheetDescription>
                <Trans>
                  Set view and download for folders and documents on this link,
                  including this file.
                </Trans>
              </SheetDescription>
            </SheetHeader>
            <div className="overflow-y-auto px-4">
              <LinkPermissionsSidebar
                linkId={permissionsLink.id}
                dataRoomId={permissionsLink.dataRoomId}
                organizationSlug={organizationSlug}
                organizationId={organizationId}
                onSaved={async () => {
                  setPermissionsLink(null);
                  await refetch();
                }}
              />
            </div>
          </ResizableSheetContent>
        </Sheet>
      )}
    </div>
  );
}
