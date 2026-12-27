"use client";

import { useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import { Archive } from "@hvelv/ui/components/icons";

import { SettingsField } from "@/components/common/settings/SettingsField";
import { ArchiveGroupDialog } from "@/features/datarooms/components/room/GroupsList/ArchiveGroupDialog";
import { usePinnedGroups } from "@/features/datarooms/hooks/pins/usePinnedGroups";
import { useGroup, useGroupActions } from "@/features/sharing";

interface GeneralTabProps {
  groupId: string;
  dataRoomId: string;
  organizationSlug: string;
  organizationId: string;
  readOnly?: boolean | undefined;
}

export function GeneralTab({
  groupId,
  dataRoomId,
  organizationSlug,
  organizationId,
  readOnly = false,
}: GeneralTabProps) {
  const { t } = useLingui();
  const [isArchiveOpen, setArchiveOpen] = useState(false);
  const { group, isPending } = useGroup({
    organizationSlug,
    organizationId,
    groupId,
  });
  const { update, archive } = useGroupActions({
    organizationSlug,
    organizationId,
  });
  const { updatePinnedGroupName, unpinGroup } = usePinnedGroups(
    organizationSlug,
    dataRoomId,
  );

  const groupName = group?.name ?? "";
  const isGroupArchived = Boolean(group?.archivedAt);
  const isReadOnly = readOnly || isGroupArchived;

  if (!isPending && !group) {
    return (
      <Card>
        <CardContent className="p-6">
          <p className="text-muted-foreground text-sm">{t`Group not found.`}</p>
        </CardContent>
      </Card>
    );
  }

  const handleUpdateName = async (data: { value: string }) => {
    const result = await update({
      groupId,
      name: data.value,
    });

    if (result.success) {
      updatePinnedGroupName(groupId, data.value);
    }

    return result;
  };

  const handleUpdateDescription = async (data: { value: string }) => {
    const result = await update({
      groupId,
      description: data.value,
    });

    return result;
  };

  const handleArchiveGroup = async () => {
    const result = await archive(groupId);

    if (result.success) {
      unpinGroup(groupId);
    }

    return result;
  };

  return (
    <div className="space-y-6" aria-busy={isPending || undefined}>
      <SettingsField
        title={t`Group Name`}
        description={t`The name of this group. This will be visible to all members.`}
        onSubmit={handleUpdateName}
        defaultValue={group?.name ?? ""}
        type="text"
        placeholder={t`e.g., Investors, Board Members, Clients`}
        maxLength={255}
        helpText={t`Max 255 characters.`}
        disabled={isReadOnly}
        isLoading={isPending}
      />

      <SettingsField
        title={t`Description`}
        description={t`An optional description for this group.`}
        onSubmit={handleUpdateDescription}
        defaultValue={group?.description ?? ""}
        type="textarea"
        placeholder={t`Add a description for this group...`}
        maxLength={500}
        helpText={t`Max 500 characters.`}
        disabled={isReadOnly}
        isLoading={isPending}
      />

      {!isReadOnly ? (
        <Card className="gap-0 p-0!">
          <CardHeader className="flex flex-col gap-0 border-b py-2!">
            <CardTitle className="text-base font-medium">
              {t`Archive`}
            </CardTitle>
            <CardDescription className="text-xs">
              {t`Hide from the active list and block viewer access. Members, links, and permissions are preserved.`}
            </CardDescription>
          </CardHeader>
          <CardFooter className="flex items-center justify-end px-6 py-2">
            <Button
              variant="outline"
              text={t`Archive`}
              icon={<Archive className="h-4 w-4" />}
              onClick={() => setArchiveOpen(true)}
              disabled={isPending}
            />
          </CardFooter>
        </Card>
      ) : null}

      <ArchiveGroupDialog
        isOpen={isArchiveOpen}
        onClose={() => setArchiveOpen(false)}
        isArchived={false}
        description={t`Archive "${groupName}"? Viewers will lose access through this group until you restore it.`}
        onConfirm={handleArchiveGroup}
      />
    </div>
  );
}
