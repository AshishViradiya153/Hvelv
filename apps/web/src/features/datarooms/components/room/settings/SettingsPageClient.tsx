"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLingui } from "@lingui/react/macro";

import { formatDate } from "@hvelv/shared/lib/format";
import { Button } from "@hvelv/ui/components/button";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import { Copy } from "@hvelv/ui/components/icons";
import { useDateTimeContext } from "@hvelv/ui/context/datetimeContext";

import { ResourceErrorStateCard } from "@/components/common/ResourceErrorStateCard";
import {
  DangerZone,
  SettingsField,
} from "@/components/common/settings/SettingsField";
import { ScaffoldContainer } from "@/components/layouts";
import { PowerIcon, useAdvancedGate, useRoomCapGate } from "@/features/billing";
import { DuplicateDataroomDialog } from "@/features/datarooms/components/DuplicateDataroomDialog";
import {
  useOptionalRoomReadOnly,
  useShell,
} from "@/features/datarooms/components/room/shell/ShellContext";
import { ArchiveRoomDialog } from "@/features/datarooms/components/rooms/ArchiveRoomDialog";
import { usePinnedRooms } from "@/features/datarooms/hooks/pins/usePinnedRooms";
import { useOrgIdentity } from "@/features/organization";
import { deleteRoom, updateRoom } from "@/lib/actions/room";
import { invalidateOrgRooms } from "@/lib/query/invalidation";
import {
  parseRoomSettingsTab,
  roomUrlBySlug,
} from "@/lib/utils/routes/dataroomRoutes";

import { AccessTable } from "./AccessTable";
import { SettingsTagsSection } from "./SettingsTagsSection";

export function SettingsPageClient() {
  return <SettingsPageContent />;
}

function SettingsPageContent() {
  const { t } = useLingui();
  const { timeZone } = useDateTimeContext();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { dataroom, organizationSlug, isPending, refetch } = useShell();
  const activeTab = parseRoomSettingsTab(searchParams.get("tab"));
  const [isArchiveOpen, setArchiveOpen] = useState(false);
  const [duplicateOpen, setDuplicateOpen] = useState(false);

  const duplicateGate = useAdvancedGate(organizationSlug, "duplicateDataroom");
  const roomCap = useRoomCapGate({ organizationSlug });
  const { can } = useOrgIdentity();
  const canManageAdmin = can("admin");
  const readOnly = useOptionalRoomReadOnly() || Boolean(dataroom?.isArchived);
  const { unpinRoom, updatePinnedRoomName } = usePinnedRooms(organizationSlug);

  const isLoading = isPending;
  const roomId = dataroom?.id ?? "";
  const roomName = dataroom?.name ?? "";
  const roomDescription = dataroom?.description ?? "";
  const roomOrganizationId = dataroom?.organizationId ?? "";
  const roomOnlyUploads = dataroom?.roomOnlyUploads ?? false;
  const roomTags = dataroom?.tags ?? [];
  const roomCreatedAt = dataroom?.createdAt;
  const roomEnableQA = dataroom?.enableQA ?? false;

  const handleUpdateName = async (data: { value: string }) => {
    if (!dataroom) return { success: false };

    const result = await updateRoom({
      dataRoomId: roomId,
      name: data.value,
      organizationId: roomOrganizationId,
    });

    if (result.success) {
      updatePinnedRoomName(roomId, data.value);
      await invalidateOrgRooms(organizationSlug);
    }

    return result;
  };

  const handleUpdateDescription = async (data: { value: string }) => {
    if (!dataroom) return { success: false };

    const result = await updateRoom({
      dataRoomId: roomId,
      description: data.value || null,
      organizationId: roomOrganizationId,
    });

    if (result.success) {
      await invalidateOrgRooms(organizationSlug);
    }

    return result;
  };

  const handleDeleteDataroom = async () => {
    if (!dataroom) return { success: false };

    const result = await deleteRoom({
      dataRoomId: roomId,
      organizationId: roomOrganizationId,
    });

    if (result.success) {
      await invalidateOrgRooms(organizationSlug);
      router.push(`/organization/${organizationSlug}/datarooms`);
    }

    return result;
  };

  // A settled query with no dataroom is a terminal state, not a loading one.
  if (!isPending && !dataroom) {
    return (
      <ScaffoldContainer size="small">
        <ResourceErrorStateCard onRetry={() => void refetch()} />
      </ScaffoldContainer>
    );
  }

  return (
    <>
      <ScaffoldContainer size="small">
        {activeTab === "general" && (
          <Suspense fallback={null}>
            <div className="space-y-6" aria-busy={isLoading || undefined}>
              <SettingsField
                title={t`Dataroom Name`}
                description={t`The name of your dataroom.`}
                onSubmit={handleUpdateName}
                defaultValue={roomName}
                type="text"
                placeholder={t`e.g., Q4 Financial Reports, Client Documents`}
                maxLength={255}
                helpText={t`Max 255 characters.`}
                disabled={readOnly}
                isLoading={isLoading}
              />

              <SettingsField
                title={t`Description`}
                description={t`A brief description of your dataroom.`}
                onSubmit={handleUpdateDescription}
                defaultValue={roomDescription}
                type="textarea"
                placeholder={t`Enter a description for this dataroom...`}
                maxLength={1000}
                helpText={t`Max 1000 characters.`}
                disabled={readOnly}
                required={false}
                isLoading={isLoading}
              />

              <SettingsField
                title={t`Room-only uploads`}
                description={t`When enabled, files uploaded into this data room (from the room, collect links, agreements, or tasks) stay in the room and never appear in All Documents. Turn off to also place new uploads in your organization library.`}
                onSubmit={async (data) => {
                  if (!dataroom) return { success: false };

                  const result = await updateRoom({
                    dataRoomId: roomId,
                    roomOnlyUploads: Boolean(data.value),
                    organizationId: roomOrganizationId,
                  });
                  if (result.success) {
                    await invalidateOrgRooms(organizationSlug);
                  }
                  return result;
                }}
                defaultValue={roomOnlyUploads}
                type="toggle"
                disabled={readOnly}
                isLoading={isLoading}
              />

              {dataroom && !readOnly ? (
                <SettingsTagsSection
                  key={roomId}
                  organizationSlug={organizationSlug}
                  dataroomId={roomId}
                  tags={roomTags}
                  onAfterSave={async () => {
                    await invalidateOrgRooms(organizationSlug);
                  }}
                />
              ) : null}

              <SettingsField
                title={t`Created At`}
                description={t`The date when this dataroom was created. This cannot be changed.`}
                onSubmit={async () => ({
                  success: false,
                  error: t`Created date cannot be changed`,
                })}
                defaultValue={formatDate(roomCreatedAt, {
                  ...(timeZone ? { timeZone } : {}),
                })}
                type="text"
                disabled={true}
                helpText={t`This field is read-only.`}
                isLoading={isLoading}
              />

              {!readOnly ? (
                <Card className="gap-0 p-0!">
                  <CardHeader className="flex flex-col gap-0 border-b py-2!">
                    <CardTitle className="text-base font-medium">
                      {t`Duplicate`}
                    </CardTitle>
                    <CardDescription className="text-xs">
                      {t`Create a new dataroom from this one - choose what to copy.`}
                    </CardDescription>
                  </CardHeader>
                  <CardFooter className="flex items-center justify-end px-6 py-2">
                    <Button
                      variant="outline"
                      text={t`Duplicate`}
                      icon={
                        duplicateGate.locked || roomCap.atCapacity ? (
                          <PowerIcon className="h-4 w-4" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )
                      }
                      disabled={isLoading}
                      onClick={() => {
                        duplicateGate.guard(() => {
                          roomCap.guard(() => setDuplicateOpen(true));
                        });
                      }}
                    />
                  </CardFooter>
                </Card>
              ) : null}

              {(canManageAdmin || readOnly) && (
                <Card className="gap-0 p-0!">
                  <CardHeader className="flex flex-col gap-0 border-b py-2!">
                    <CardTitle className="text-base font-medium">
                      {t`Archive`}
                    </CardTitle>
                    <CardDescription className="text-xs">
                      {readOnly
                        ? t`Archived - viewers blocked, team read-only.`
                        : t`Hide from active list and block viewer access.`}
                    </CardDescription>
                  </CardHeader>
                  {canManageAdmin ? (
                    <CardFooter className="flex items-center justify-end px-6 py-2">
                      <Button
                        variant={readOnly ? "default" : "outline"}
                        text={readOnly ? t`Unarchive` : t`Archive`}
                        disabled={isLoading}
                        onClick={() => setArchiveOpen(true)}
                      />
                    </CardFooter>
                  ) : null}
                </Card>
              )}

              {canManageAdmin ? (
                <DangerZone
                  title={t`Danger Zone`}
                  description={t`Permanently delete this dataroom and all of its data, including documents, folders, links, groups, and settings. This cannot be undone.`}
                  actionLabel={t`Delete Dataroom`}
                  onAction={handleDeleteDataroom}
                  confirmText={t`This cannot be undone.`}
                />
              ) : null}
            </div>
          </Suspense>
        )}

        {dataroom && activeTab === "members" ? (
          <AccessTable
            organizationSlug={organizationSlug}
            dataroomId={roomId}
            readOnly={readOnly}
            onMutate={() => {
              void invalidateOrgRooms(organizationSlug);
            }}
          />
        ) : null}
      </ScaffoldContainer>

      <ArchiveRoomDialog
        isOpen={isArchiveOpen}
        onClose={() => setArchiveOpen(false)}
        roomId={roomId}
        roomName={roomName}
        organizationId={roomOrganizationId}
        organizationSlug={organizationSlug}
        isArchived={readOnly}
        onSuccess={async () => {
          if (!readOnly && dataroom) {
            unpinRoom(roomId);
          }
          await invalidateOrgRooms(organizationSlug);
        }}
      />

      {dataroom && duplicateOpen ? (
        <DuplicateDataroomDialog
          sourceDataRoomId={roomId}
          sourceName={roomName}
          sourceEnableQA={roomEnableQA}
          organizationSlug={organizationSlug}
          organizationId={roomOrganizationId}
          onOpenChange={setDuplicateOpen}
          onSuccess={async (data) => {
            await invalidateOrgRooms(organizationSlug);
            router.push(roomUrlBySlug(organizationSlug, data.id));
          }}
        />
      ) : null}
      {duplicateGate.LimitDialog}
      {roomCap.LimitDialog}
    </>
  );
}
