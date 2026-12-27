import "server-only";

import type { DbOrTx, Link as LinkRow } from "@hvelv/db";
import type { ErrorCodes } from "@hvelv/shared/api/error-codes";

import { ApiError } from "@/lib/api/errors";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";

import {
  createLinkCore,
  DuplicateLinkKeyError,
  type CreateLinkCoreContext,
  type CreateLinkCoreInput,
} from "./linkCrud";

export { DuplicateLinkKeyError };

export type CreateLinkRecordContext = CreateLinkCoreContext;

interface NewLink {
  link: LinkRow;
  dispatch: Dispatch | null;
}

export async function createLinkInTx(
  tx: DbOrTx,
  merged: CreateLinkCoreInput,
  context: CreateLinkRecordContext,
): Promise<NewLink> {
  const result = await createLinkCore(tx, merged, context);

  if (!result.ok) {
    const fail = (code: ErrorCodes, message: string): never => {
      throw new ApiError({ code, message });
    };
    switch (result.error.code) {
      case "link_already_exists":
        throw new DuplicateLinkKeyError(result.error.key);
      case "reserved_path":
        return fail(
          "unprocessable_entity",
          `Reserved path: ${result.error.key}`,
        );
      case "reserved_key":
        return fail(
          "unprocessable_entity",
          `Reserved key: ${result.error.key}`,
        );
      case "invalid_key_format":
        return fail("unprocessable_entity", "Invalid key format");
      case "domain_not_found_or_unverified":
        return fail("not_found", "Domain not found or unverified");
      case "collect_room_not_found":
      case "room_not_found":
        return fail("not_found", "Data room not found");
      case "collect_folder_not_found":
        return fail("not_found", "Folder not found");
      case "collect_folder_not_in_room":
        return fail("not_found", "Folder not found in the selected data room");
      case "collect_destination_both":
        return fail(
          "bad_request",
          "Collect link cannot target a room and a library folder",
        );
      case "collect_room_required":
        return fail("bad_request", "A data room is required for this folder");
      case "group_not_found":
        return fail("not_found", "Group not found");
      case "group_room_mismatch":
        return fail("bad_request", "Group does not belong to this data room");
      case "group_archived":
        return fail(
          "bad_request",
          "Archived groups cannot be assigned to links.",
        );
      case "link_not_found":
        return fail("not_found", "Link not found");
      case "failed":
        return fail("internal_server_error", "Failed to create link");
      case "validation_failed":
        return fail("unprocessable_entity", result.error.message);
      case "plan_feature_unavailable":
        return fail("unprocessable_entity", result.error.message);
      case "bad_request":
        return fail("bad_request", result.error.message);
      case "forbidden":
        return fail("forbidden", result.error.message);
      default: {
        const unmapped: never = result.error;
        return unmapped;
      }
    }
  }

  return result.data;
}
