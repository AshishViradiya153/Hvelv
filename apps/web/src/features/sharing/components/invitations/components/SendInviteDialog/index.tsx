"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { Dialog } from "@hvelv/ui/components/dialog";

import { useLinkPage, type Link } from "@/features/links";
import useInviteCampaign from "@/features/sharing/hooks/invitations/useInviteCampaign";
import useInviteSettings from "@/features/sharing/hooks/invitations/useInviteSettings";
import { useInviteTemplates } from "@/features/sharing/hooks/invitations/useInviteTemplates";
import {
  defaultSubject,
  toInviteContext,
} from "@/features/sharing/shared/invitations/shared.ts";
import {
  formDefaults,
  formFromCampaign,
} from "@/features/sharing/shared/invitations/templates/inviteForm.ts";
import { sanitizeRichTextHtml } from "@/lib/utils/sanitizeRichTextHtml";

import { InviteDialogBody } from "./InviteDialogBody";

interface SendInviteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  link: Link | null;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  initialRecipients?: string[] | undefined;
  editCampaignId?: string | null | undefined;
  duplicateFromCampaignId?: string | null | undefined;
  contentName?: string | undefined;
  onSuccess?: (() => void) | undefined;
}

const EMPTY_RECIPIENTS: string[] = [];

export function SendInviteDialog({
  open,
  onOpenChange,
  link,
  organizationId,
  organizationName,
  organizationSlug,
  initialRecipients = EMPTY_RECIPIENTS,
  editCampaignId = null,
  duplicateFromCampaignId = null,
  contentName,
  onSuccess,
}: SendInviteDialogProps) {
  const { t, i18n } = useLingui();
  const tr = React.useMemo(() => msgTr(i18n), [i18n]);

  const linkTypeContext = link ? toInviteContext(link.linkType) : "DOCUMENT";

  const contentLabel = contentName ?? link?.name ?? t`Shared content`;

  const { settings } = useInviteSettings({
    organizationSlug,
    organizationId,
  });

  const { templates: allTemplates } = useInviteTemplates({
    organizationSlug,
    organizationId,
    withContent: true,
  });

  const { link: linkDetails } = useLinkPage({
    organizationSlug,
    organizationId,
    linkId: link?.id ?? "",
    enabled: open && Boolean(link),
  });

  const initialSubject = React.useMemo(() => {
    if (!link) return "";
    return defaultSubject(linkTypeContext, organizationName, contentLabel, tr);
  }, [link, linkTypeContext, organizationName, contentLabel, tr]);

  const templates = React.useMemo(
    () =>
      allTemplates.filter(
        (template) =>
          !template.linkTypeContext ||
          template.linkTypeContext === linkTypeContext,
      ),
    [allTemplates, linkTypeContext],
  );

  const initialFormValues = React.useMemo(() => {
    const values = formDefaults({
      initialRecipients,
      initialSubject,
      distributionMode: settings?.defaultDistributionMode,
      allowList: linkDetails?.allowList,
      organizationName,
      contentLabel,
      templates,
    });
    // The default template's body is server-sanitized, but the substituted
    // variables still need a URL-scheme check before entering the editor.
    return {
      ...values,
      customMessage: sanitizeRichTextHtml(values.customMessage),
    };
  }, [
    initialRecipients,
    initialSubject,
    settings?.defaultDistributionMode,
    linkDetails?.allowList,
    organizationName,
    contentLabel,
    templates,
  ]);

  const canCloseRef = React.useRef<() => boolean>(() => true);
  const bindCanClose = React.useCallback((getter: () => boolean) => {
    canCloseRef.current = getter;
  }, []);
  const handleDialogOpenChange = React.useCallback(
    (next: boolean) => {
      if (!next && !canCloseRef.current()) return;
      onOpenChange(next);
    },
    [onOpenChange],
  );

  const sourceCampaignId = editCampaignId ?? duplicateFromCampaignId;
  const isDuplicating = Boolean(duplicateFromCampaignId && !editCampaignId);

  const { campaign: campaignDetail, isPending: campaignIsPending } =
    useInviteCampaign({
      organizationSlug,
      organizationId,
      linkId: link?.id ?? "",
      campaignId: sourceCampaignId,
      enabled: open && Boolean(link) && Boolean(sourceCampaignId),
    });

  const campaignFormValues = React.useMemo(
    () =>
      sourceCampaignId && campaignDetail
        ? formFromCampaign(campaignDetail, {
            duplicate: isDuplicating,
            allowList: linkDetails?.allowList,
          })
        : undefined,
    [campaignDetail, isDuplicating, linkDetails?.allowList, sourceCampaignId],
  );

  const bodyKey = editCampaignId
    ? `${link?.id ?? "link"}:edit:${editCampaignId}`
    : duplicateFromCampaignId
      ? `${link?.id ?? "link"}:duplicate:${duplicateFromCampaignId}`
      : `${link?.id ?? "link"}:new`;

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      {open && link ? (
        <InviteDialogBody
          key={bodyKey}
          link={link}
          organizationId={organizationId}
          organizationName={organizationName}
          organizationSlug={organizationSlug}
          initialFormValues={initialFormValues}
          campaignFormValues={campaignFormValues}
          isLoadingCampaign={Boolean(sourceCampaignId && campaignIsPending)}
          campaignLoadFailed={Boolean(
            sourceCampaignId && !campaignIsPending && !campaignDetail,
          )}
          initialSubject={initialSubject}
          contentLabel={contentLabel}
          templates={templates}
          editCampaignId={editCampaignId}
          duplicateFromCampaignId={duplicateFromCampaignId}
          linkAllow={linkDetails?.allowList}
          onOpenChange={onOpenChange}
          onBindCanClose={bindCanClose}
          onSuccess={onSuccess}
        />
      ) : null}
    </Dialog>
  );
}
