"use client";

import type { DataroomWire } from "@/features/datarooms/server/preview/serializeDataroom";
import { CreateLinkButton, useLinkPicker } from "@/features/links";

export function CreateLinkAction({
  dataroom,
  organizationSlug,
  groupId,
}: {
  dataroom: DataroomWire;
  organizationSlug: string;
  groupId?: string | undefined;
}) {
  const { linkPresets, agreements, isPending } = useLinkPicker(
    organizationSlug,
    true,
    { includeTags: false },
  );

  return (
    <CreateLinkButton
      dataRoomId={dataroom.id}
      organizationSlug={organizationSlug}
      organizationId={dataroom.organizationId}
      linkPresets={linkPresets}
      agreements={agreements}
      groupId={groupId}
      resourceName={dataroom.name}
      disabled={isPending}
    />
  );
}
