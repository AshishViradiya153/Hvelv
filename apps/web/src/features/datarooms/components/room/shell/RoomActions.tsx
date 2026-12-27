"use client";

import dynamic from "next/dynamic";

import type { DataroomWire } from "@/features/datarooms/server/preview/serializeDataroom";
import { useGroup } from "@/features/sharing";

import {
  CreateGroupButtonLoading,
  CreateLinkActionLoading,
  QAPageActionsLoading,
  TasksPageActionsLoading,
} from "./RoomActionLoading";

const CreateLinkAction = dynamic(
  () =>
    import("@/features/datarooms/components/room/groups/CreateLinkAction").then(
      (m) => ({
        default: m.CreateLinkAction,
      }),
    ),
  { ssr: false, loading: () => <CreateLinkActionLoading /> },
);

const CreateGroupLinkAction = dynamic(
  () =>
    import("@/features/datarooms/components/room/groups/CreateLinkAction").then(
      (m) => ({
        default: m.CreateLinkAction,
      }),
    ),
  { ssr: false, loading: () => <CreateLinkActionLoading isGroup /> },
);

const CreateGroupButton = dynamic(
  () =>
    import("@/features/datarooms/components/room/groups/CreateGroupButton").then(
      (m) => ({
        default: m.CreateGroupButton,
      }),
    ),
  { ssr: false, loading: CreateGroupButtonLoading },
);

const QAPageActions = dynamic(
  () =>
    import("@/features/datarooms/components/room/qa/QAPageActions").then(
      (m) => ({
        default: m.QAPageActions,
      }),
    ),
  { ssr: false, loading: QAPageActionsLoading },
);

const TasksPageActions = dynamic(
  () =>
    import("@/features/datarooms/components/room/tasks/manage/TasksPageActions").then(
      (m) => ({
        default: m.TasksPageActions,
      }),
    ),
  { ssr: false, loading: TasksPageActionsLoading },
);

export function RoomActions({
  dataroom,
  organizationSlug,
  groupId,
  isTasksPage,
  isQAPage,
  isGroupsListPage,
  isGroupsArchivedView,
  canCreateGroup,
}: {
  dataroom: DataroomWire;
  organizationSlug: string;
  groupId: string | undefined;
  isTasksPage: boolean;
  isQAPage: boolean;
  isGroupsListPage: boolean;
  isGroupsArchivedView: boolean;
  canCreateGroup: boolean;
}) {
  const { group, isPending: groupIsPending } = useGroup({
    organizationSlug,
    organizationId: dataroom.organizationId,
    groupId: groupId ?? "",
    enabled: Boolean(groupId),
  });

  if (dataroom.isArchived) return undefined;

  if (isTasksPage) {
    return <TasksPageActions />;
  }

  if (isQAPage) {
    return (
      <QAPageActions
        dataRoomId={dataroom.id}
        organizationId={dataroom.organizationId}
        organizationSlug={organizationSlug}
        enableQA={dataroom.enableQA}
      />
    );
  }

  if (isGroupsListPage) {
    if (isGroupsArchivedView || !canCreateGroup) return undefined;
    return (
      <CreateGroupButton
        dataRoomId={dataroom.id}
        organizationId={dataroom.organizationId}
        organizationSlug={organizationSlug}
      />
    );
  }

  if (groupId && (groupIsPending || !group || group.archivedAt)) {
    return undefined;
  }

  const LinkAction = groupId ? CreateGroupLinkAction : CreateLinkAction;
  return (
    <LinkAction
      dataroom={dataroom}
      organizationSlug={organizationSlug}
      groupId={groupId}
    />
  );
}
