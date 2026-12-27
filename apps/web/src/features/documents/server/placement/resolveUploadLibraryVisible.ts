import "server-only";

import {
  findDataroomUploadPolicy,
  type RoomActor,
} from "@/features/datarooms/server";
import { resolveLibraryVisible } from "@/features/documents/shared/resolveLibraryVisible";

/** Single decision point for mirroring room uploads into the library; null when the org does not own the room. */
export async function resolveUploadLibraryVisible(
  dataRoomId: string | null | undefined,
  organizationId: string,
  override: boolean | undefined,
  actor: RoomActor,
): Promise<boolean | null> {
  if (!dataRoomId) return override ?? true;

  const room = await findDataroomUploadPolicy(
    dataRoomId,
    organizationId,
    actor,
  );
  if (!room) return null;

  return resolveLibraryVisible(override, room.roomOnlyUploads);
}
