"use client";

import { useState } from "react";
import Link from "next/link";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";

import { lockIcon, type AdvancedGate } from "@/features/billing";
import type { LinkPage } from "@/features/content/server";
import { DocumentTypeIcon } from "@/features/documents";
import { ChangeDocDialog } from "@/features/links/components/dialogs/ChangeDocDialog";
import { TabLink } from "@/features/organization";
import { canRetargetDoc } from "@/lib/constants/linkTypes";
import { getOrgDocDetailUrl } from "@/lib/utils/routes/orgDocumentsRoutes";

interface LinkContentSectionProps {
  link: LinkPage;
  organizationSlug: string;
  organizationId: string;
  refresh: () => Promise<void>;
  advGate: AdvancedGate;
}

export function LinkContentSection({
  link,
  organizationSlug,
  organizationId,
  refresh,
  advGate,
}: LinkContentSectionProps) {
  const { t } = useLingui();
  const [open, setOpen] = useState(false);

  const canRetarget = canRetargetDoc(link);

  if (!canRetarget || !link.document) {
    return null;
  }

  const versionsHref = getOrgDocDetailUrl(organizationSlug, link.document.id, {
    tab: "versions",
  });

  return (
    <div className="border-border bg-card rounded-lg border p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
            <Trans>Content</Trans>
          </p>
          <div className="flex min-w-0 items-center gap-2">
            <TabLink
              organizationSlug={organizationSlug}
              target={{ kind: "document", documentId: link.document.id }}
              name={link.document.name}
              icon={
                link.document.contentType ?? link.document.type ?? undefined
              }
              className="group flex min-w-0 items-center gap-2 text-sm font-medium underline-offset-3 hover:underline hover:decoration-dotted"
            >
              <DocumentTypeIcon
                value={link.document.contentType ?? link.document.type}
                size={20}
              />
              <span className="truncate">{link.document.name}</span>
            </TabLink>
          </div>
          <p className="text-muted-foreground text-xs">
            <Trans>Same URL keeps working when you change the document.</Trans>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            text={t`Change document`}
            icon={lockIcon(advGate.isLocked("linkRetarget"), undefined)}
            disabled={link.isArchived}
            onClick={() => advGate.guard(() => setOpen(true), "linkRetarget")}
          />
          <Button asChild variant="outline" size="sm" text={t`New version`}>
            <Link href={versionsHref}>{t`New version`}</Link>
          </Button>
        </div>
      </div>

      <ChangeDocDialog
        link={link}
        organizationSlug={organizationSlug}
        organizationId={organizationId}
        open={open}
        onOpenChange={setOpen}
        onSuccess={() => {
          void refresh();
        }}
      />
    </div>
  );
}
