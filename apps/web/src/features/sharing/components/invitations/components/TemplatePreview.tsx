"use client";

import { useMemo, useSyncExternalStore } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import {
  invitationCtaLabel,
  inviteEmailCopy,
  inviteMsgs as m,
} from "@hvelv/emails/lib/inviteMessages";
import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { cn } from "@hvelv/ui/lib/utils";

import {
  applyVarsHtml,
  applyVarsText,
  SUBJECT_PLACEHOLDER,
} from "@/features/sharing/shared/invitations/shared.ts";
import {
  previewVars,
  toPreviewBody,
  type LinkType,
} from "@/features/sharing/shared/invitations/templates/template.ts";

interface Props {
  subject: string;
  body: string;
  linkType: LinkType;
  orgName: string;
}

const messageProseClassName =
  "text-foreground text-sm leading-relaxed [&_a]:text-primary [&_li]:text-foreground [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:text-foreground [&_p]:my-0 [&_p]:text-foreground [&_p+p]:mt-3 [&_strong]:font-semibold [&_strong]:text-foreground [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:text-foreground";

export function TemplatePreview({ subject, body, linkType, orgName }: Props) {
  const { i18n } = useLingui();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const tr = msgTr(i18n);

  const sample = useMemo(
    () => previewVars(linkType, orgName, tr),
    [linkType, orgName, tr],
  );

  const vars = useMemo(
    () => ({
      organizationName: sample.orgName,
      contentName: sample.contentName,
      senderName: sample.senderName,
    }),
    [sample],
  );

  const resolvedSubject = useMemo(
    () => applyVarsText(subject || SUBJECT_PLACEHOLDER, vars),
    [subject, vars],
  );

  const resolvedBody = useMemo(() => applyVarsHtml(body, vars), [body, vars]);
  const previewBody = useMemo(
    () => toPreviewBody(resolvedBody, mounted),
    [resolvedBody, mounted],
  );

  const copy = inviteEmailCopy(sample.inviteType);
  const headline = tr(copy.headline, vars);
  const greeting = tr(m.greeting);
  const messageLabel = tr(m.customMessageLabel, {
    senderName: vars.senderName,
  });
  const cta = invitationCtaLabel(i18n, sample.inviteType);
  const sentBy = tr(m.sentBy, {
    ...vars,
    senderEmail: sample.senderEmail,
  });

  const hasSubject = Boolean(subject.trim());

  return (
    <div className="bg-background text-foreground flex h-full min-h-0 w-full flex-col">
      <div className="border-border shrink-0 border-b p-3">
        <p className="text-muted-foreground mb-1 text-xs">
          <Trans>Subject</Trans>
        </p>
        <p
          className={cn(
            "text-base leading-snug font-semibold",
            hasSubject ? "text-foreground" : "text-muted-foreground",
          )}
        >
          {resolvedSubject}
        </p>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <div className="mx-auto flex w-full max-w-none flex-col gap-4">
          <p className="text-foreground text-lg leading-snug font-semibold tracking-tight">
            {headline}
          </p>

          <p className="text-muted-foreground text-sm leading-relaxed">
            {greeting}
          </p>

          {previewBody ? (
            <div className="space-y-2">
              <p className="text-foreground text-sm font-semibold">
                {messageLabel}
              </p>
              {previewBody.kind === "html" ? (
                <div
                  className={messageProseClassName}
                  dangerouslySetInnerHTML={{ __html: previewBody.content }}
                />
              ) : (
                <p className={cn(messageProseClassName, "whitespace-pre-wrap")}>
                  {previewBody.content}
                </p>
              )}
            </div>
          ) : (
            <p className="text-muted-foreground text-sm leading-relaxed italic">
              <Trans>Your message will appear here.</Trans>
            </p>
          )}

          <div className="pt-2">
            <span
              aria-hidden
              className="bg-primary text-primary-foreground inline-block rounded-lg px-5 py-2.5 text-sm font-semibold"
            >
              {cta}
            </span>
          </div>

          <p className="text-muted-foreground text-sm leading-relaxed">
            {sentBy}
          </p>
        </div>
      </div>
    </div>
  );
}
