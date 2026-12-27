"use client";

import Link from "next/link";
import { Trans } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Card, CardContent } from "@hvelv/ui/components/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@hvelv/ui/components/empty";
import { ArrowLeft, Trash2 } from "@hvelv/ui/components/icons";

import {
  getOrgDocsRootUrl,
  getPersonalDocsRootUrl,
} from "@/lib/utils/routes/orgDocumentsRoutes";

export function EmptyTrashState({
  organizationSlug,
  space = "library",
}: {
  organizationSlug?: string | undefined;
  space?: "library" | "personal" | undefined;
}) {
  const backUrl = organizationSlug
    ? space === "personal"
      ? getPersonalDocsRootUrl(organizationSlug)
      : getOrgDocsRootUrl(organizationSlug, "organization")
    : null;
  return (
    <Card className="bg-card flex h-full w-full flex-col gap-0 rounded-md border py-0 shadow-sm">
      <CardContent className="flex min-h-0 flex-1 flex-col gap-4 p-6 md:p-10">
        <Empty className="flex flex-1 flex-col justify-center border-0 p-0">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Trash2 className="text-muted-foreground h-6 w-6" />
            </EmptyMedia>
            <EmptyTitle>
              <Trans>Trash is empty</Trans>
            </EmptyTitle>
            <EmptyDescription>
              <Trans>
                Items you delete will appear here. You can restore them or
                permanently delete them.
              </Trans>
            </EmptyDescription>
          </EmptyHeader>
          {backUrl ? (
            <EmptyContent>
              <Button asChild variant="outline" size="sm">
                <Link href={backUrl}>
                  <ArrowLeft className="size-4" />
                  <Trans>Back to content</Trans>
                </Link>
              </Button>
            </EmptyContent>
          ) : null}
        </Empty>
      </CardContent>
    </Card>
  );
}
