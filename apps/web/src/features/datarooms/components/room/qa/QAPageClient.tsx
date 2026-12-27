"use client";

import { useMemo } from "react";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { useQueryState } from "nuqs";

import { ScaffoldContainer, ScaffoldSection } from "@/components/layouts";
import { useResetPageBeyondCount } from "@/features/content";
import { useShell } from "@/features/datarooms/components/room/shell/ShellContext";
import useRoomQuestions from "@/features/datarooms/hooks/qa/useRoomQuestions";
import { useOrgIdentity, useRoomQAViewMode } from "@/features/organization";
import {
  qaAskedByParser,
  qaAssignedToParser,
  qaDocumentIdParser,
  qaFolderIdParser,
  qaIsPublishedParser,
  qaPageParser,
  qaPerPageParser,
  qaPriorityParser,
  qaSortParser,
  qaStatusParser,
} from "@/lib/localization/nuqs";
import { columnSortOrDefault } from "@/lib/parsers/columnSortParam";

import { QAEmptyState } from "./QAEmptyState";

const QATable = dynamic(() =>
  import("./QATable").then((m) => ({ default: m.QATable })),
);

const QAChatView = dynamic(() =>
  import("./chat/QAChatView").then((m) => ({ default: m.QAChatView })),
);

export function QAPageClient() {
  return <QAPageContent />;
}

function QAPageShell({ children }: { children: React.ReactNode }) {
  return (
    <ScaffoldContainer className="flex h-full min-h-0 w-full max-w-full flex-1 flex-col p-0!">
      <ScaffoldSection
        isFullWidth
        className="flex min-h-0 flex-1 flex-col py-0!"
      >
        {children}
      </ScaffoldSection>
    </ScaffoldContainer>
  );
}

function QAPageContent() {
  const { t } = useLingui();
  const params = useParams();
  const dataroomId = String(params["id"]);
  const { dataroom, organizationSlug } = useShell();
  const { organizationId: shellOrganizationId } = useOrgIdentity();
  const roomId = dataroom?.id ?? dataroomId;
  const organizationId = dataroom?.organizationId ?? shellOrganizationId;
  const { isChatView } = useRoomQAViewMode();

  const [sortParam] = useQueryState("qaSort", qaSortParser);
  const [status] = useQueryState("status", qaStatusParser);
  const [priority] = useQueryState("priority", qaPriorityParser);
  const [assignedToId] = useQueryState("assignedToId", qaAssignedToParser);
  const [isPublished] = useQueryState("isPublished", qaIsPublishedParser);
  const [documentId] = useQueryState("documentId", qaDocumentIdParser);
  const [folderId] = useQueryState("folderId", qaFolderIdParser);
  const [askedBy] = useQueryState("askedBy", qaAskedByParser);
  const [page, setPage] = useQueryState("qaPage", qaPageParser);
  const [perPage] = useQueryState("qaPerPage", qaPerPageParser);

  const sort = useMemo(
    () =>
      columnSortOrDefault(sortParam ?? null, [{ id: "createdAt", desc: true }]),
    [sortParam],
  );

  const {
    questions,
    total,
    isPending: rawQuestionsIsPending,
    isFetching: questionsIsFetching,
    error: questionsError,
    refetch: refetchQuestions,
  } = useRoomQuestions({
    organizationSlug,
    organizationId,
    dataroomId: roomId,
    status: status ?? undefined,
    priority: priority ?? undefined,
    assignedToId: assignedToId ?? undefined,
    isPublished: isPublished ?? undefined,
    documentId: documentId ?? undefined,
    folderId: folderId ?? undefined,
    sort,
    askedBy: askedBy ?? undefined,
    page,
    perPage,
    enabled: Boolean(organizationId),
  });

  const questionsIsPending = Boolean(rawQuestionsIsPending);

  useResetPageBeyondCount(
    page,
    questionsIsPending
      ? Math.max(1, page)
      : Math.max(1, Math.ceil(total / Math.max(1, perPage))),
    setPage,
  );

  if (!organizationId) {
    return (
      <QAPageShell>
        <div className="text-muted-foreground p-6 text-center text-sm">
          {t`Organization not available.`}
        </div>
      </QAPageShell>
    );
  }

  const hasActiveFilters =
    (status != null && status.length > 0) ||
    priority != null ||
    assignedToId != null ||
    isPublished != null ||
    documentId != null ||
    folderId != null ||
    askedBy != null;
  const isEmptyResult =
    !questionsIsPending &&
    !questionsError &&
    questions.length === 0 &&
    total === 0 &&
    !hasActiveFilters;

  return (
    <QAPageShell>
      <div className="flex min-h-0 flex-1 flex-col">
        {isEmptyResult ? (
          <QAEmptyState
            organizationSlug={organizationSlug}
            organizationId={organizationId}
            dataRoomId={roomId}
          />
        ) : isChatView ? (
          <QAChatView
            questions={questions}
            total={total}
            perPage={perPage}
            dataRoomId={roomId}
            organizationId={organizationId}
            organizationSlug={organizationSlug}
            isLoading={questionsIsPending && questions.length === 0}
            isFetching={questionsIsFetching}
            error={questionsError}
            onRetry={() => void refetchQuestions()}
          />
        ) : (
          <QATable
            questions={questions}
            total={total}
            perPage={perPage}
            dataRoomId={roomId}
            organizationId={organizationId}
            organizationSlug={organizationSlug}
            isLoading={questionsIsPending && questions.length === 0}
            isFetching={questionsIsFetching}
            error={questionsError}
            onRetry={() => void refetchQuestions()}
          />
        )}
      </div>
    </QAPageShell>
  );
}
