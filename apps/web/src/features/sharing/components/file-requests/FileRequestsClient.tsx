"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@hvelv/ui/components/dropdownMenu";
import { ChevronDown, Plus } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import { PageLayout, ScaffoldContainer } from "@/components/layouts";
import { CollectVisitsTable } from "@/features/analytics";
import { lockIcon, useAdvancedGate } from "@/features/billing";
import { useAgreementsPicker, useLinksTableData } from "@/features/content";
import {
  createLinkKey,
  CsvImportMenuItem,
  LinksTable,
  useCsvImportShortcut,
  useLinkPresets,
} from "@/features/links";
import { useOrg } from "@/features/organization";
import { useTags } from "@/features/tags";
import { invalidateOrgLinks } from "@/lib/query/invalidation";

const CREATE_SHORTCUT_KBD = (
  <KbdGroup>
    <Kbd>C</Kbd>
  </KbdGroup>
);

const CreateLinkSheet = dynamic(
  () =>
    import("@/features/links").then((m) => ({
      default: m.CreateLinkSheet,
    })),
  { ssr: false },
);

const BulkLinksSheet = dynamic(
  () =>
    import("@/features/links").then((m) => ({
      default: m.BulkLinksSheet,
    })),
  { ssr: false },
);

type Sheet = null | "create" | "bulk";

export function FileRequestsClient() {
  return <FileRequestsContent />;
}

function FileRequestsContent() {
  const { t } = useLingui();
  const { slug: organizationSlug, organizationId } = useOrg();
  const advGate = useAdvancedGate(organizationSlug, "collect");
  const { guard } = advGate;

  const {
    links,
    total,
    pageCount,
    perPage,
    isPending: linksIsPending,
    isFetching: linksIsFetching,
    error: linksError,
    refetch: refetchLinks,
    linkTableFilters,
  } = useLinksTableData({
    organizationSlug,
    organizationId,
    enabled: !!organizationSlug,
    fileRequestMode: true,
  });

  const { linkPresets = [] } = useLinkPresets({
    organizationSlug,
    organizationId,
    enabled: !!organizationSlug,
  });
  const { agreements = [] } = useAgreementsPicker(
    organizationSlug,
    !!organizationSlug,
    organizationId,
  );
  const { tags = [] } = useTags({
    organizationSlug,
    organizationId,
    enabled: !!organizationSlug,
  });

  const [sheet, setSheet] = useState<Sheet>(null);

  const onCollectSuccess = useCallback(() => {
    void invalidateOrgLinks(organizationSlug);
  }, [organizationSlug]);

  const openCreate = useCallback(() => {
    guard(() => setSheet("create"));
  }, [guard]);

  const handleBulkImport = useCallback(() => {
    guard(() => setSheet("bulk"));
  }, [guard]);

  useKeyboardShortcut(createLinkKey(), openCreate, { priority: 1 });
  useCsvImportShortcut(handleBulkImport);

  const primaryButton = (
    <div className="inline-flex items-stretch rounded-md shadow-xs [&_button]:shadow-none">
      <Button
        type="button"
        onClick={openCreate}
        disabled={!advGate.dataReady}
        icon={lockIcon(advGate.locked, <Plus className="h-4 w-4" />)}
        text={t`Create link`}
        shortcut={CREATE_SHORTCUT_KBD}
        className="rounded-r-none border-r-0"
        innerClassName="rounded-r-none"
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="default"
            size="icon"
            className="border-primary-foreground/25 rounded-l-none border-l"
            innerClassName="rounded-l-none"
            aria-label={t`More create collect link options`}
            disabled={!advGate.dataReady}
            icon={lockIcon(advGate.locked, <ChevronDown className="h-4 w-4" />)}
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-64">
          <CsvImportMenuItem onSelect={handleBulkImport} />
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );

  return (
    <PageLayout
      title={t`Collect documents`}
      subtitle={t`Share a link so clients can upload files, with the same access controls as your other links.`}
      primaryActions={primaryButton}
      scaffoldSectionClassName="h-full w-full pt-2 pb-0"
      size="full"
    >
      <CreateLinkSheet
        isOpen={sheet === "create"}
        onClose={() => setSheet(null)}
        onSuccess={onCollectSuccess}
        organizationSlug={organizationSlug}
        organizationId={organizationId ?? ""}
        linkPresets={linkPresets}
        agreements={agreements}
        fileRequestMode
        advGate={advGate}
      />

      <BulkLinksSheet
        isOpen={sheet === "bulk"}
        onOpenChange={(open) => setSheet(open ? "bulk" : null)}
        organizationId={organizationId ?? ""}
        organizationSlug={organizationSlug}
        resourceName={t`Collect links`}
        linkPresets={linkPresets}
        fileRequestMode
      />

      <ScaffoldContainer>
        <div className="space-y-8">
          <CollectVisitsTable
            organizationSlug={organizationSlug}
            organizationId={organizationId ?? ""}
          />
          <LinksTable
            links={links}
            total={total}
            pageCount={pageCount}
            perPage={perPage}
            organizationSlug={organizationSlug}
            organizationId={organizationId ?? ""}
            linkPresets={linkPresets}
            agreements={agreements}
            tags={tags}
            fileRequestMode
            advGate={advGate}
            linkTableFilters={linkTableFilters}
            isLoading={linksIsPending && links.length === 0}
            isFetching={linksIsFetching}
            error={linksError}
            onRetry={() => void refetchLinks()}
          />
        </div>
      </ScaffoldContainer>
      {advGate.LimitDialog}
    </PageLayout>
  );
}
