"use client";

import { useCallback, useMemo, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { ORGS_QUERY_KEY } from "@hvelv/shared/lib/orgSlugResolution";
import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { Mail } from "@hvelv/ui/components/icons";

import { refreshSession } from "@/features/auth";
import { readRestErrorBody } from "@/lib/api/clientErrors";
import { orgFetch } from "@/lib/fetcher";
import {
  invalidateGlobalUrls,
  invalidateKey,
  invalidateOrgUrls,
} from "@/lib/query/invalidation";
import { isUuid } from "@/lib/utils/isUuid";

interface AcceptInvitationModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationName?: string | undefined;
  organizationSlug?: string | undefined;
}

function AcceptInvitationModal({
  open,
  onOpenChange,
  organizationName,
  organizationSlug,
}: AcceptInvitationModalProps) {
  const params = useParams();
  const searchParams = useSearchParams();
  const inviteToken = searchParams.get("inviteToken") ?? undefined;
  // Invite links carry the invitation id too: the accept endpoint prefers it
  // over slug lookup (session-verified email match, no emailed token needed).
  const invitationIdParam = searchParams.get("invitationId");
  const invitationId = isUuid(invitationIdParam)
    ? invitationIdParam
    : undefined;
  const router = useRouter();
  const { t } = useLingui();
  const slug = String(organizationSlug || params["slug"]);
  const [isPending, setIsPending] = useState(false);

  const handleAccept = useCallback(async () => {
    if (!slug) return;

    setIsPending(true);
    try {
      const response = await orgFetch(`/api/invitations/accept`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, inviteToken, invitationId }),
      });

      if (!response.ok) {
        const body: unknown = await response.json().catch(() => null);
        toast.error(
          readRestErrorBody(
            body,
            response.status,
            t`Failed to accept invitation`,
          ).message,
        );
        return;
      }

      const data: unknown = await response.json();
      const organization =
        typeof data === "object" && data !== null && "organization" in data
          ? data.organization
          : undefined;
      const orgSlug =
        (typeof organization === "object" &&
        organization !== null &&
        "slug" in organization &&
        typeof organization.slug === "string"
          ? organization.slug
          : undefined) || slug;

      onOpenChange(false);

      await refreshSession();
      await Promise.all([
        invalidateKey(ORGS_QUERY_KEY),
        invalidateOrgUrls("/api/organization", orgSlug),
        invalidateGlobalUrls("/api/invitations/incoming"),
      ]);

      toast.success(t`You now are a part of this organization!`);

      router.replace(`/organization/${orgSlug}`);
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : t`Failed to accept invitation`;
      toast.error(errorMessage);
    } finally {
      setIsPending(false);
    }
  }, [slug, inviteToken, invitationId, onOpenChange, router, t]);

  const displayName = organizationName || slug || "...";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-md"
        hideClose
        onEscapeKeyDown={(event) => event.preventDefault()}
        onPointerDownOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="text-foreground h-5 w-5" />
            <Trans>Organization Invitation</Trans>
          </DialogTitle>
        </DialogHeader>
        <DialogSection>
          <DialogDescription className="text-muted-foreground">
            <Trans>
              You&apos;ve been invited to join and collaborate on the{" "}
              <span className="text-foreground font-semibold">
                {displayName}
              </span>{" "}
              organization.
            </Trans>
          </DialogDescription>
        </DialogSection>
        <DialogFooter>
          <Button
            type="button"
            onClick={handleAccept}
            disabled={isPending}
            loading={isPending}
            text={isPending ? t`Accepting...` : t`Accept Invitation`}
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function useAcceptInviteModal() {
  const [open, setOpen] = useState(false);
  const [organizationName, setOrganizationName] = useState<
    string | undefined
  >();
  const [organizationSlug, setOrganizationSlug] = useState<
    string | undefined
  >();

  const AcceptInviteModal = useCallback(() => {
    return (
      <AcceptInvitationModal
        open={open}
        onOpenChange={setOpen}
        organizationName={organizationName}
        organizationSlug={organizationSlug}
      />
    );
  }, [open, organizationName, organizationSlug]);

  return useMemo(
    () => ({
      setOpen: (newOpen: boolean, name?: string, slug?: string) => {
        setOpen(newOpen);
        if (name) setOrganizationName(name);
        if (slug) setOrganizationSlug(slug);
      },
      AcceptInvitationModal: AcceptInviteModal,
    }),
    [AcceptInviteModal],
  );
}
