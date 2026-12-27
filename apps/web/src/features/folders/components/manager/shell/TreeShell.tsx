"use client";

import { useLingui } from "@lingui/react/macro";

import { PageLayout } from "@/components/layouts";
import { useDocCapGate } from "@/features/billing";
import { LazyUploadSplitButton, useContentEmpty } from "@/features/content";
import { CreateFolderButton } from "@/features/folders/components/CreateFolderButton";
import type { ContentFilter, RouteFilter } from "@/lib/constants";

export default function TreeShell({
  organizationSlug,
  folderId,
  filter,
  space = "library",
  children,
}: {
  organizationSlug: string;
  folderId: string | null;
  filter?: RouteFilter | undefined;
  space?: "library" | "personal" | undefined;
  children?: React.ReactNode | undefined;
}) {
  const { t } = useLingui();
  const isPersonal = space === "personal";
  const getActiveFilter = (): ContentFilter => {
    if (filter === "deleted") return "deleted";
    return "organization";
  };

  const activeFilter = getActiveFilter();
  const inTrash = activeFilter === "deleted";
  const docCap = useDocCapGate({
    organizationSlug,
    enabled: activeFilter !== "deleted",
  });
  const contentEmpty = useContentEmpty();
  const hideActions = contentEmpty || inTrash;

  return (
    <PageLayout
      title={isPersonal ? t`Personal Documents` : t`All Documents`}
      primaryActions={
        hideActions ? undefined : (
          <LazyUploadSplitButton
            guard={docCap.guard}
            dataReady={docCap.dataReady}
            atCapacity={docCap.atCapacity}
            LimitDialog={docCap.LimitDialog}
            organizationSlug={organizationSlug}
            folderId={folderId}
            showAutoUnzip={!isPersonal}
          />
        )
      }
      secondaryActions={
        hideActions ? undefined : (
          <CreateFolderButton
            organizationSlug={organizationSlug}
            parentFolderId={folderId}
            activeFilter={activeFilter}
            space={space}
            tooltip={t`Create Folder`}
            ariaLabel={t`Create Folder`}
          />
        )
      }
      navigationItems={[]}
      size="full"
      scaffoldSectionClassName="pt-2! pb-0!"
    >
      {children}
    </PageLayout>
  );
}
