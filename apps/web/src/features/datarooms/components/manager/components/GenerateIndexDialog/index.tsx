"use client";

import { useMemo } from "react";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";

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
import { FileSpreadsheet } from "@hvelv/ui/components/icons";

import {
  DropdownSelect,
  type DropdownItemOption,
} from "@/components/common/forms/DropdownSelect";
import {
  ALL_COLS,
  COL_LABELS,
  DEFAULT_COLS,
  ExportColumnsSection,
  type IndexFileCol,
} from "@/features/content";
import type { Link } from "@/features/links";

import { FormatSection } from "./sections/FormatSection";
import { useGenerateIndex } from "./useGenerateIndex";

function linkOption(link: Link, translate: MsgTr): DropdownItemOption {
  const secondary =
    link.domain?.slug && link.key
      ? `${link.domain.slug}/${link.key}`
      : link.key
        ? `/view/${link.key}`
        : `/view/${link.id}`;
  const linkSuffix = link.id.slice(-5);
  return {
    value: link.id,
    label:
      link.name ||
      (link.key ? `/${link.key}` : translate(msg`Link #${linkSuffix}`)),
    description: secondary,
  };
}

interface GenerateIndexDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  organizationSlug: string;
  dataroomId: string;
  linkId?: string | undefined;
}

export function GenerateIndexDialog({
  isOpen,
  onOpenChange,
  organizationSlug,
  dataroomId,
  linkId,
}: GenerateIndexDialogProps) {
  const { t, i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const columns = useMemo(
    () => ({
      all: ALL_COLS,
      defaults: DEFAULT_COLS,
      labels: Object.fromEntries(
        ALL_COLS.map((col) => [col, tr(COL_LABELS[col])]),
      ) as Record<IndexFileCol, string>,
    }),
    [tr],
  );
  const state = useGenerateIndex({
    isOpen,
    onOpenChange,
    organizationSlug,
    dataroomId,
    linkId,
  });

  const {
    isGenerating,
    indexFormat,
    setIndexFormat,
    colMode,
    colModeLabels,
    setColModeValue,
    customCols,
    toggleCol,
    colError,
    eligibleLinks,
    selectedLink,
    noLinks,
    setLinkSearch,
    effectiveLinkId,
    selected,
    handleOpenChange,
    generate,
  } = state;

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="text-primary h-4 w-4" />
            <span>
              <Trans>Generate Dataroom Index File</Trans>
            </span>
          </DialogTitle>
          <DialogDescription>
            {linkId ? (
              <Trans>
                Select a format to generate a downloadable index of this
                dataroom&apos;s folders and documents for this link.
              </Trans>
            ) : (
              <Trans>
                Select a link and format to generate a downloadable index of
                this dataroom&apos;s folders and documents.
              </Trans>
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogSection className="space-y-4">
          {!linkId ? (
            <div className="space-y-2">
              <h4 className="text-sm font-medium">
                <Trans>Select link</Trans>
              </h4>
              <DropdownSelect
                value={effectiveLinkId}
                placeholder={noLinks ? t`No available links` : t`Select a link`}
                disabled={noLinks}
                contentClassName="max-h-[50vh]"
                onSearchChange={setLinkSearch}
                pinnedOptions={
                  selectedLink &&
                  !eligibleLinks.some((link) => link.id === selectedLink.id)
                    ? [linkOption(selectedLink, t)]
                    : undefined
                }
                options={eligibleLinks.map((link) => linkOption(link, t))}
                onValueChange={(value) => state.setSelectedLinkId(value ?? "")}
              />
            </div>
          ) : null}

          <ExportColumnsSection
            colMode={colMode}
            onColModeChange={setColModeValue}
            colModeLabels={colModeLabels}
            columns={columns}
            selected={selected}
            onToggleCol={toggleCol}
            colError={colError}
          />

          <FormatSection value={indexFormat} onChange={setIndexFormat} />
        </DialogSection>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={isGenerating}
            text={t`Cancel`}
          />
          <Button
            type="button"
            onClick={generate}
            disabled={
              isGenerating ||
              !effectiveLinkId ||
              (colMode === "custom" && customCols.length === 0)
            }
            loading={isGenerating}
            text={isGenerating ? t`Generating` : t`Generate`}
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
