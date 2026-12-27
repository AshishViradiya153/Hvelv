"use client";

import { Trans } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import { NAME_COLUMN_WIDTH, NAME_LINK_CLASS } from "@hvelv/ui/lib/dataTable";
import { cn } from "@hvelv/ui/lib/utils";

import { DocumentTypeIcon } from "@/features/documents/components/cells/DocumentTypeIcon";
import { TabLink } from "@/features/organization";

import type { DocumentsTableRow } from "./useDocumentsTable";

interface DocumentNameCellProps {
  document: DocumentsTableRow;
  organizationSlug: string;
  dataroomId?: string | undefined;
}

export function DocumentNameCell({
  document,
  organizationSlug,
  dataroomId,
}: DocumentNameCellProps) {
  const type = document.type;
  const contentType = document.contentType;
  const isAgreement = "isAgreement" in document ? document.isAgreement : false;

  return (
    <div className="flex items-center gap-2">
      <TabLink
        organizationSlug={organizationSlug}
        target={{
          kind: "document",
          documentId: document.id,
          ...(dataroomId ? { dataroomId } : {}),
        }}
        name={document.name}
        icon={contentType ?? type ?? undefined}
        className={cn(NAME_COLUMN_WIDTH.cellClassName, NAME_LINK_CLASS)}
      >
        <DocumentTypeIcon value={contentType ?? type} size={20} />
        <ScrollText>{document.name}</ScrollText>
      </TabLink>
      {isAgreement && (
        <Badge variant="outline" size="xs">
          <Trans>Agreement</Trans>
        </Badge>
      )}
    </div>
  );
}
