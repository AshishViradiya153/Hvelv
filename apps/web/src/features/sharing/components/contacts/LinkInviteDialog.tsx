"use client";

import * as React from "react";
import { msg } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";

import { msgTr, type MsgTr } from "@hvelv/shared/lib/i18n/msgTr";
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
import { Label } from "@hvelv/ui/components/label";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import { useLinkOptions, type Link } from "@/features/links";
import { SendInviteDialog } from "@/features/sharing/components/invitations";

interface LinkInviteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationSlug: string;
  organizationId: string;
  organizationName: string;
  initialRecipients: string[];
  onSuccess?: (() => void) | undefined;
}

function linkDisplayLabel(link: Link, tr: MsgTr) {
  const suffix = link.id.slice(-5);
  return link.name || (link.key ? `/${link.key}` : tr(msg`Link #${suffix}`));
}

function linkDisplayDescription(link: Link) {
  if (link.domain?.slug && link.key) {
    return `${link.domain.slug}/${link.key}`;
  }
  if (link.key) return `/view/${link.key}`;
  return `/view/${link.id}`;
}

export function LinkInviteDialog({
  open,
  onOpenChange,
  organizationSlug,
  organizationId,
  organizationName,
  initialRecipients,
  onSuccess,
}: LinkInviteDialogProps) {
  const { t, i18n } = useLingui();
  const tr = msgTr(i18n);
  const [selectedLinkId, setSelectedLinkId] = React.useState("");
  const [isSendOpen, setSendOpen] = React.useState(false);

  const {
    options: eligibleLinks,
    byId,
    search,
    setSearch,
    isPending,
  } = useLinkOptions({
    organizationSlug,
    organizationId,
    enabled: open,
  });

  // Defaults to the newest link only before a search narrows the list.
  const resolvedLinkId =
    selectedLinkId || (search ? "" : (eligibleLinks[0]?.id ?? ""));
  const selectedLink = resolvedLinkId ? byId(resolvedLinkId) : null;
  const noLinks = !search && !isPending && eligibleLinks.length === 0;

  const resetFlow = () => {
    setSelectedLinkId("");
    setSearch("");
    setSendOpen(false);
  };

  const handleClose = (next: boolean) => {
    if (!next) {
      resetFlow();
    }
    onOpenChange(next);
  };

  const handleContinue = () => {
    if (!selectedLink) return;
    setSendOpen(true);
  };

  const recipientCount = initialRecipients.length;

  return (
    <>
      <Dialog open={open && !isSendOpen} onOpenChange={handleClose}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Mail className="h-5 w-5" />
              <Trans>Send via email</Trans>
            </DialogTitle>
            <DialogDescription>
              <Trans>
                Choose a link to share with{" "}
                <Plural
                  value={recipientCount}
                  one="# contact"
                  other="# contacts"
                />
                .
              </Trans>
            </DialogDescription>
          </DialogHeader>

          <DialogSection className="space-y-2">
            <Label>
              <Trans>Link</Trans>
            </Label>
            <DropdownSelect
              value={resolvedLinkId}
              placeholder={noLinks ? t`No available links` : t`Select a link`}
              disabled={noLinks}
              contentClassName="max-h-[50vh]"
              onSearchChange={setSearch}
              pinnedOptions={
                selectedLink &&
                !eligibleLinks.some((link) => link.id === selectedLink.id)
                  ? [
                      {
                        value: selectedLink.id,
                        label: linkDisplayLabel(selectedLink, tr),
                        description: linkDisplayDescription(selectedLink),
                      },
                    ]
                  : undefined
              }
              options={eligibleLinks.map((link) => ({
                value: link.id,
                label: linkDisplayLabel(link, tr),
                description: linkDisplayDescription(link),
                keywords: [
                  link.name ?? "",
                  link.key ?? "",
                  link.domain?.slug ?? "",
                  link.id,
                ].filter(Boolean),
              }))}
              onValueChange={(value) => setSelectedLinkId(value ?? "")}
            />
          </DialogSection>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleClose(false)}
              text={t`Cancel`}
            />
            <Button
              type="button"
              disabled={!selectedLink || isPending}
              onClick={handleContinue}
              text={t`Continue`}
            />
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SendInviteDialog
        key={selectedLink?.id ?? "no-link"}
        open={isSendOpen}
        onOpenChange={(next) => {
          setSendOpen(next);
          if (!next) {
            resetFlow();
            onOpenChange(false);
          }
        }}
        link={selectedLink}
        organizationId={organizationId}
        organizationName={organizationName}
        organizationSlug={organizationSlug}
        initialRecipients={initialRecipients}
        onSuccess={onSuccess}
      />
    </>
  );
}
