"use client";

import { useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { Button } from "@hvelv/ui/components/button";

import { shareVisitorUpload } from "@/lib/actions/linkPerms";
import { invalidateOrgLinks } from "@/lib/query/invalidation";

/** A visitor's upload (or change to one), hidden from the room's links until shared. */
export function PermsReviewBanner({
  organizationId,
  organizationSlug,
  dataRoomId,
  documentId,
  state,
  taskSubmission,
  onShared,
}: {
  organizationId: string;
  organizationSlug: string;
  dataRoomId: string;
  documentId: string;
  state: "NEW" | "UPDATED";
  taskSubmission: boolean;
  onShared: () => unknown;
}) {
  const { t } = useLingui();
  const [sharing, setSharing] = useState(false);

  const share = async () => {
    setSharing(true);
    try {
      const result = await shareVisitorUpload({
        organizationId,
        dataRoomId,
        documentId,
      });
      if (!result.success) throw new Error(result.error);
      await onShared();
      await invalidateOrgLinks(organizationSlug);
      toast.success(t`Shared with the room's links`);
    } catch (error) {
      toast.error(
        error instanceof Error && error.message
          ? error.message
          : t`Failed to share this file`,
      );
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="bg-muted/50 border-border flex flex-col gap-3 rounded-md border px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
      <p className="text-foreground">
        {taskSubmission ? (
          <Trans>
            Uploaded by a visitor for a task. It stays hidden from every link
            until you approve the submission in its task.
          </Trans>
        ) : state === "UPDATED" ? (
          <Trans>
            A visitor changed this file. It stays hidden from links that inherit
            it until you share it again; links you granted it keep showing it.
          </Trans>
        ) : (
          <Trans>
            Uploaded by a visitor. It stays hidden from every link until you
            share it; each link&apos;s new-file setting then applies.
          </Trans>
        )}
      </p>
      {!taskSubmission && (
        <Button
          variant="default"
          size="sm"
          className="shrink-0"
          text={t`Share with links`}
          loading={sharing}
          disabled={sharing}
          onClick={() => void share()}
        />
      )}
    </div>
  );
}
