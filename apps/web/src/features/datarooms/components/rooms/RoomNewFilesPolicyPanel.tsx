"use client";

import { useCallback, useEffect } from "react";
import Link from "next/link";
import { Trans, useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { asLinkId, asOrganizationId } from "@hvelv/shared/lib/ids";
import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";
import { Label } from "@hvelv/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@hvelv/ui/components/radioGroup";
import { cn } from "@hvelv/ui/lib/utils";

import { useLinkPolicyRadioOptions } from "@/features/datarooms/shared/rooms/newContentPolicyChoices.ts";
import type { LinkRoomNewContentPolicy } from "@/features/datarooms/shared/rooms/newContentPolicyTypes";
import { useOrgIdentity } from "@/features/organization";
import { getLink, updateRoomNewFilesPolicy } from "@/lib/actions/link";
import { invalidateOrgLinks } from "@/lib/query/invalidation";
import { optimisticMutationOptions } from "@/lib/query/mutations";
import { apiQueryOptions } from "@/lib/query/options";
import { newFilesUrl } from "@/lib/utils/routes/settingsRoutes";

export const NEW_FILES_POLICY_ANCHOR_ID = "dataroom-link-new-files-policy";

export function RoomNewFilesPolicyPanel({
  linkId,
  organizationSlug,
  className,
}: {
  linkId: string;
  organizationSlug: string;
  className?: string | undefined;
}) {
  const { t } = useLingui();
  const { organizationId } = useOrgIdentity();
  const radioOptions = useLinkPolicyRadioOptions();
  const queryClient = useQueryClient();

  const detailKey = organizationId
    ? orgDataKey(
        `/api/v1/links/${linkId}/new-files-policy`,
        organizationSlug,
        organizationId,
      )
    : null;
  const policyQuery = useQuery({
    ...apiQueryOptions<LinkRoomNewContentPolicy>(
      detailKey,
      "links/new-files-policy",
      async () => {
        const res = await getLink({
          linkId: asLinkId(linkId),
          organizationId: asOrganizationId(organizationId ?? ""),
        });
        if (!res.success || !res.data) {
          throw new Error(res.error ?? t`Could not load link settings`);
        }
        return res.data.dataroomNewContentPermissionPolicy ?? "inherit";
      },
    ),
    enabled: Boolean(organizationId),
  });
  const policyLoaded = policyQuery.isSuccess;
  const newFilesPolicy = policyQuery.data ?? "inherit";

  useEffect(() => {
    if (policyQuery.error) {
      toast.error(
        policyQuery.error instanceof Error
          ? policyQuery.error.message
          : t`Could not load link settings`,
      );
    }
  }, [policyQuery.error, t]);

  const policyMutation = useMutation({
    ...optimisticMutationOptions({
      mutationKey: ["link-new-files-policy", linkId],
      mutationFn: async (next: LinkRoomNewContentPolicy) => {
        const res = await updateRoomNewFilesPolicy({
          linkId: asLinkId(linkId),
          organizationId: asOrganizationId(organizationId ?? ""),
          dataroomNewContentPermissionPolicy: next,
        });
        if (!res.success) throw new Error(res.error);
        return next;
      },
      queryClient,
      queryFilters: { queryKey: detailKey ? [detailKey] : [] },
      update: (_current, next) => next,
      invalidate: async () => {
        await invalidateOrgLinks(organizationSlug);
      },
    }),
  });

  const { mutate: mutatePolicy } = policyMutation;

  const handleNewFilesPolicyChange = useCallback(
    (value: string) => {
      const next = value as LinkRoomNewContentPolicy;
      if (next === newFilesPolicy) return;
      if (!organizationId) {
        toast.error(t`Organization not loaded`);
        return;
      }
      mutatePolicy(next, {
        onError: (error) => {
          toast.error(
            error instanceof Error ? error.message : t`Something went wrong`,
          );
        },
      });
    },
    [newFilesPolicy, organizationId, mutatePolicy, t],
  );
  const policySaving = policyMutation.isPending;

  return (
    <div
      id={NEW_FILES_POLICY_ANCHOR_ID}
      className={cn("scroll-mt-4 space-y-3", className)}
    >
      <div>
        <p className="text-foreground text-sm font-medium">
          {t`New files on this link`}
        </p>
        <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
          <Trans>
            When this link uses per-folder or per-file permissions, we add
            permission rows for each new folder and file. Choose how those rows
            should behave, or use the same default as in{" "}
            <Link
              href={newFilesUrl(organizationSlug)}
              className="text-primary underline"
              onClick={(e) => e.stopPropagation()}
            >
              Settings → New files on links
            </Link>
            .
          </Trans>
        </p>
      </div>
      <RadioGroup
        className="flex flex-col gap-2"
        aria-busy={!policyLoaded || undefined}
        value={policyLoaded ? newFilesPolicy : ""}
        onValueChange={(v) => void handleNewFilesPolicyChange(v)}
        disabled={!policyLoaded || policySaving}
      >
        {radioOptions.map((opt) => {
          const id = `dr-ncp-link-${linkId}-${opt.value}`;
          const selected = policyLoaded && newFilesPolicy === opt.value;
          return (
            <div
              key={opt.value}
              className={cn(
                "flex items-start gap-3 rounded-lg border px-2 py-2",
                selected
                  ? "border-primary bg-primary/5"
                  : "border-border hover:bg-muted/50",
              )}
            >
              <RadioGroupItem value={opt.value} id={id} className="mt-0.5" />
              <Label
                htmlFor={id}
                className="min-w-0 flex-1 cursor-pointer space-y-0.5 font-normal"
              >
                <span className="text-sm font-medium">{opt.title}</span>
                <p className="text-muted-foreground text-xs">
                  {opt.kind === "inherit" ? (
                    <Trans>
                      Uses the default from Organization settings → New files on
                      links.
                    </Trans>
                  ) : (
                    opt.body
                  )}
                </p>
              </Label>
            </div>
          );
        })}
      </RadioGroup>
    </div>
  );
}
