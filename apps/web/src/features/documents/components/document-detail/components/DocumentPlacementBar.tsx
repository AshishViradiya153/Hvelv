"use client";

import { useCallback } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Database, Eye, EyeOff } from "@hvelv/ui/components/icons";
import { InfoIcon } from "@hvelv/ui/components/infoIcon";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import { Switch } from "@hvelv/ui/components/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import { cn } from "@hvelv/ui/lib/utils";

import { HoverPrefetchLink as Link } from "@/components/common/HoverPrefetchLink";
import { useDocument, type DocumentDetail } from "@/features/documents";
import { setLibraryVisible } from "@/lib/actions/libraryVisible";
import {
  invalidateOrgQueries,
  invalidateRoomDocs,
} from "@/lib/query/invalidation";
import {
  mutationKeys,
  optimisticMutationOptions,
  orgUrlFilters,
} from "@/lib/query/mutations";
import { getDataroomDocDetailUrl } from "@/lib/utils/routes/dataroomRoutes";

type DocumentRoom = {
  id: string;
  name: string;
};

type DocumentPlacementBarProps = {
  documentId: string;
  organizationSlug: string;
  organizationId: string;
  datarooms: DocumentRoom[];
  libraryVisible: boolean;
  activeDataroomId?: string | undefined;
  refetchDocument: ReturnType<typeof useDocument>["refetch"];
  inline?: boolean | undefined;
};

export function DocumentPlacementBar({
  documentId,
  organizationSlug,
  organizationId,
  datarooms,
  libraryVisible,
  activeDataroomId,
  refetchDocument,
  inline = false,
}: DocumentPlacementBarProps) {
  const { t } = useLingui();
  const queryClient = useQueryClient();

  const inDatarooms = datarooms.length > 0;
  const visibilityMutation = useMutation(
    optimisticMutationOptions({
      mutationKey: mutationKeys.documents(
        organizationSlug,
        "set-library-visible",
      ),
      mutationFn: async (nextVisible: boolean) => {
        const result = await setLibraryVisible({
          documentId,
          libraryVisible: nextVisible,
          organizationId,
        });
        if (!result.success) {
          throw new Error(result.error || t`Failed to update document`);
        }
        return result;
      },
      queryClient,
      queryFilters: orgUrlFilters(
        `/api/v1/documents/${documentId}/detail`,
        organizationSlug,
      ),
      update: (current, nextVisible) => {
        const document = current as DocumentDetail | undefined;
        return document
          ? { ...document, libraryVisible: nextVisible }
          : document;
      },
      invalidate: () =>
        Promise.all([
          invalidateOrgQueries(
            organizationSlug,
            ["docs", "folders"],
            queryClient,
          ),
          ...(activeDataroomId
            ? [
                invalidateRoomDocs(
                  organizationSlug,
                  activeDataroomId,
                  queryClient,
                ),
              ]
            : []),
          refetchDocument(),
        ]),
    }),
  );

  const { mutateAsync: setLibraryVisibleMutate, isPending: visibilityPending } =
    visibilityMutation;

  const handleLibraryVisibleChange = useCallback(
    async (nextVisible: boolean) => {
      if (!inDatarooms || visibilityPending) return;
      if (nextVisible === libraryVisible) return;

      const promise = setLibraryVisibleMutate(nextVisible);

      toast.promise(promise, {
        loading: nextVisible
          ? t`Showing in All Documents`
          : t`Hiding from All Documents`,
        success: nextVisible
          ? t`Shown in All Documents`
          : t`Hidden from All Documents`,
        error: (error: unknown) =>
          error instanceof Error ? error.message : t`Failed to update document`,
      });

      await promise.catch(() => undefined);
    },
    [
      inDatarooms,
      libraryVisible,
      setLibraryVisibleMutate,
      t,
      visibilityPending,
    ],
  );

  if (!inDatarooms) {
    return null;
  }

  const roomChips = datarooms.map((room) => {
    const isActive = activeDataroomId === room.id;
    return (
      <Tooltip key={room.id}>
        <TooltipTrigger asChild>
          <Link
            href={getDataroomDocDetailUrl(
              organizationSlug,
              room.id,
              documentId,
            )}
            className={cn(
              "border-border bg-background inline-flex max-w-full min-w-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-medium transition-colors sm:max-w-[14rem] sm:gap-1.5 sm:px-2",
              "hover:bg-muted/60 hover:text-foreground",
              isActive && "border-primary/40 bg-primary/5 text-foreground",
            )}
          >
            <Database className="text-muted-foreground size-3 shrink-0 sm:size-3.5" />
            <ScrollText>{room.name}</ScrollText>
          </Link>
        </TooltipTrigger>
        <TooltipContent>
          <Trans>Open data room</Trans>
        </TooltipContent>
      </Tooltip>
    );
  });

  const libraryControl = (
    <div className="inline-flex items-center gap-1.5">
      {libraryVisible ? (
        <Eye className="text-muted-foreground size-3.5 shrink-0" />
      ) : (
        <EyeOff className="text-muted-foreground size-3.5 shrink-0" />
      )}
      <span className="text-muted-foreground hidden text-xs sm:inline sm:text-sm">
        {libraryVisible ? (
          <Trans>Visible in All Documents</Trans>
        ) : (
          <Trans>Hidden from All Documents</Trans>
        )}
      </span>
      <span className="text-muted-foreground text-xs sm:hidden">
        {libraryVisible ? <Trans>Library</Trans> : <Trans>Hidden</Trans>}
      </span>
      <InfoIcon
        content={
          libraryVisible
            ? t`Appears in All Documents and linked data rooms. Turn off to keep it only in data rooms.`
            : t`Only in data rooms. Turn on to also show it in All Documents.`
        }
      />
      <Switch
        size="sm"
        checked={libraryVisible}
        disabled={visibilityMutation.isPending}
        onCheckedChange={(checked) => {
          void handleLibraryVisibleChange(checked);
        }}
        aria-label={
          libraryVisible ? t`Hide from All Documents` : t`Show in All Documents`
        }
      />
    </div>
  );

  if (inline) {
    return (
      <>
        {roomChips}
        <span className="bg-border h-3 w-px shrink-0" aria-hidden />
        {libraryControl}
      </>
    );
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
      <span className="text-muted-foreground shrink-0 text-xs sm:text-sm">
        <Trans>In data rooms</Trans>
      </span>
      {roomChips}
      <span className="bg-border h-3 w-px shrink-0" aria-hidden />
      {libraryControl}
    </div>
  );
}
