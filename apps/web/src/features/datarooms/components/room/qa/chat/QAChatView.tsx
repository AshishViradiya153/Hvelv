"use client";

import * as React from "react";
import { useCallback, useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";

import { translateOptions } from "@hvelv/shared/lib/i18n/msgTr";
import { Badge } from "@hvelv/ui/components/badge";
import { BadgeDropdown } from "@hvelv/ui/components/badgeDropdown";
import { Button } from "@hvelv/ui/components/button";
import {
  ChevronLeft,
  Lock,
  MessageSquare,
  Trash2,
} from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";
import { Skeleton } from "@hvelv/ui/components/skeleton";
import { Switch } from "@hvelv/ui/components/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import { cn } from "@hvelv/ui/lib/utils";

import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { ViewerCell } from "@/features/analytics";
import type { RoomQuestion } from "@/features/content/server";
import { useRoomReadOnly } from "@/features/datarooms/components/room/shell/ShellContext";
import { useMemberOptions } from "@/features/organization";
import { useSearchQueryString } from "@/hooks/layout/useRouteConfig";

import { AssignedToSelector } from "../AssignedToSelector";
import { DeleteQuestionDialogs } from "../dialogs/DeleteQuestionDialogs";
import { SendResponseDialog } from "../dialogs/SendResponseDialog";
import { useQuestionActions } from "../hooks/useQuestionActions";
import {
  QA_PRIORITY_OPTIONS,
  QA_STATUS_OPTIONS,
  QA_STATUS_VARIANTS,
} from "../messageOptions";
import { QuestionThreadDialog } from "../thread/QuestionThreadDialog";
import { askerLabel, groupQuestionsByAsker } from "./groups";
import { qaEmptyMessage } from "./listEmptyMessage";
import { useAskerHistory } from "./useAskerHistory";

interface QAChatViewProps {
  questions: RoomQuestion[];
  total: number;
  perPage: number;
  dataRoomId: string;
  organizationId: string;
  organizationSlug: string;
  isLoading?: boolean | undefined;
  isFetching?: boolean | undefined;
  error?: unknown;
  onRetry?: (() => void) | undefined;
}

function questionSnippet(text: string, max = 72): string {
  const t = text.trim().replace(/\s+/g, " ");
  if (t.length <= max) return t;
  return `${t.slice(0, max)}…`;
}

export function QAChatView({
  questions,
  total,
  perPage,
  dataRoomId,
  organizationId,
  organizationSlug,
  isLoading = false,
  isFetching = false,
  error,
  onRetry,
}: QAChatViewProps) {
  const { i18n, t } = useLingui();
  const readOnly = useRoomReadOnly();
  const statusOptions = useMemo(
    () => translateOptions(QA_STATUS_OPTIONS, t),
    [t],
  );
  const priorityOptions = useMemo(
    () => translateOptions(QA_PRIORITY_OPTIONS, t),
    [t],
  );
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchQueryString();
  const searchParams = useMemo(() => new URLSearchParams(search), [search]);
  const assignedMemberIds = useMemo(
    () => [
      ...new Set(
        questions
          .map((question) => question.assignedTo?.id)
          .filter((id): id is string => Boolean(id)),
      ),
    ],
    [questions],
  );
  const { members, setSearch: setMemberSearch } = useMemberOptions({
    organizationSlug,
    organizationId,
    dataRoomId,
    includeIds: assignedMemberIds,
  });

  const [listSearch, setListSearch] = React.useState("");
  const [mobilePanel, setMobilePanel] = React.useState<"list" | "thread">(
    "list",
  );

  const selectedThreadId = searchParams.get("qaThread");
  const page = (() => {
    const n = parseInt(
      searchParams.get("qaPage") ?? searchParams.get("page") ?? "1",
      10,
    );
    return Number.isFinite(n) && n >= 1 ? n : 1;
  })();
  const pageCount = Math.max(1, Math.ceil(total / perPage));

  const [prevSelectedThreadId, setPrevSelectedThreadId] =
    React.useState(selectedThreadId);
  if (prevSelectedThreadId !== selectedThreadId) {
    setPrevSelectedThreadId(selectedThreadId);
    if (!selectedThreadId) {
      setMobilePanel("list");
    }
  }

  const setQuery = useCallback(
    (updates: Record<string, string | null>) => {
      const params = new URLSearchParams(search);
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === "") params.delete(key);
        else params.set(key, value);
      }
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname);
    },
    [pathname, router, search],
  );

  const handleDeleted = useCallback(
    (questionId: string) => {
      if (selectedThreadId === questionId) {
        setQuery({ qaThread: null });
      }
    },
    [selectedThreadId, setQuery],
  );

  const {
    isPending,
    responseQuestion,
    setResponseQuestion,
    deleteQuestionId,
    setDeleteQuestionId,
    handleTogglePublish,
    handleUpdateStatus,
    handleUpdatePriority,
    handleUpdateAssignedTo,
    handleDelete,
  } = useQuestionActions({
    dataRoomId,
    organizationId,
    organizationSlug,
    onDeleted: handleDeleted,
  });

  const memberOptions = useMemo(() => {
    const options: Array<{
      label: string;
      value: string;
      userId: string | null;
    }> = [{ label: t`Unassigned`, value: "unassigned", userId: null }];
    if (members.length) {
      members.forEach((member) => {
        options.push({
          label: member.name || member.email,
          value: member.id,
          userId: member.id,
        });
      });
    }
    return options;
  }, [members, t]);

  const selectedQuestion = useMemo(
    () => questions.find((q) => q.id === selectedThreadId) ?? null,
    [questions, selectedThreadId],
  );

  const { askerHistory, total: askerHistoryTotal } = useAskerHistory({
    selectedQuestion,
    dataRoomId,
    organizationSlug,
  });

  const askerGroupsOnPage = useMemo(
    () => groupQuestionsByAsker(questions, t),
    [questions, t],
  );

  const filteredAskerGroups = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    if (!q) return askerGroupsOnPage;
    return askerGroupsOnPage.filter((g) => g.searchText.includes(q));
  }, [askerGroupsOnPage, listSearch]);

  const emptyLabels = useMemo(
    () => ({
      noQuestionsTitle: t`No questions yet`,
      noQuestionsHint: t`When viewers ask questions or your team adds them, they will appear here.`,
      noPageTitle: t`No questions on this page`,
      noPageHint: t`Try another page, or open Table view to adjust filters.`,
      noMatchesTitle: t`No matches`,
      noMatchesHint: t`Nothing on this page matches your search. Clear the search or try different keywords.`,
    }),
    [t],
  );

  const listEmptyMessage = useMemo(
    () =>
      qaEmptyMessage({
        isLoading,
        hasError: Boolean(error),
        questionsCount: questions.length,
        total,
        filteredGroupCount: filteredAskerGroups.length,
        labels: emptyLabels,
      }),
    [
      isLoading,
      error,
      questions.length,
      total,
      filteredAskerGroups.length,
      emptyLabels,
    ],
  );

  const selectThread = (id: string) => {
    setQuery({ qaThread: id });
    setMobilePanel("thread");
  };

  const conversationsLabel = i18n._(
    plural(filteredAskerGroups.length, {
      one: "# conversation",
      other: "# conversations",
    }),
  );
  const listColumn = (
    <div
      className={cn(
        "border-border flex min-h-0 w-full flex-col md:flex md:w-[min(100%,380px)] md:shrink-0 md:border-r",
        mobilePanel === "thread" && "hidden md:flex",
      )}
    >
      <div className="border-border bg-muted/30 shrink-0 space-y-2 border-b p-3">
        <Input
          placeholder={t`Filter by name or email...`}
          value={listSearch}
          onChange={(e) => setListSearch(e.target.value)}
          aria-label={t`Search conversations on current page`}
          className="h-9"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {isLoading ? (
          <div className="space-y-3 p-3" aria-hidden>
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="space-y-2 rounded-md border p-3">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            ))}
          </div>
        ) : listEmptyMessage ? (
          <div className="text-muted-foreground flex flex-col items-center gap-2 p-6 text-center">
            <p className="text-foreground text-sm font-medium">
              {listEmptyMessage.title}
            </p>
            <p className="max-w-[240px] text-xs">{listEmptyMessage.hint}</p>
          </div>
        ) : (
          <ul
            className="divide-border divide-y"
            aria-label={t`Conversations on this page (one row per person)`}
          >
            {filteredAskerGroups.map((filteredAskerGroup) => {
              const latestQuestion = filteredAskerGroup.latest;
              const active = latestQuestion.id === selectedThreadId;
              return (
                <li key={filteredAskerGroup.key}>
                  <div
                    role="button"
                    tabIndex={0}
                    aria-current={active ? "true" : undefined}
                    onClick={() => selectThread(latestQuestion.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        selectThread(latestQuestion.id);
                      }
                    }}
                    className={cn(
                      "hover:bg-muted/50 focus-visible:ring-ring flex w-full cursor-pointer flex-col gap-2 px-3 py-3 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none",
                      active && "bg-muted/60",
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start">
                        <ViewerCell
                          viewerName={
                            latestQuestion.user?.name ??
                            (latestQuestion.viewer ? null : undefined)
                          }
                          viewerEmail={
                            latestQuestion.viewer?.email ??
                            latestQuestion.user?.email ??
                            undefined
                          }
                          viewerId={latestQuestion.viewer?.id}
                          isEmailVerified={
                            latestQuestion.viewer?.verified ?? false
                          }
                          actorType={latestQuestion.viewer ? "VIEWER" : "USER"}
                          align="left"
                        />
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {filteredAskerGroup.count > 1 ? (
                          <Badge
                            variant="secondary"
                            size="xs"
                            className="tabular-nums"
                          >
                            {filteredAskerGroup.count}
                          </Badge>
                        ) : null}
                        <FormattedDateTime
                          date={latestQuestion.createdAt}
                          className="text-muted-foreground text-xs"
                        />
                      </div>
                    </div>

                    <div className="flex min-w-0 items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2">
                        <MessageSquare className="text-muted-foreground mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <p className="text-muted-foreground line-clamp-2 text-xs">
                          {questionSnippet(latestQuestion.question, 110)}
                        </p>
                      </div>
                      <Badge
                        variant={QA_STATUS_VARIANTS[latestQuestion.status]}
                        size="xs"
                        className="shrink-0 text-xs"
                      >
                        {statusOptions.find(
                          (statusOption) =>
                            statusOption.value === latestQuestion.status,
                        )?.label ?? latestQuestion.status}
                      </Badge>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {pageCount > 1 ? (
        <div className="border-border bg-background flex shrink-0 items-center justify-between gap-2 border-t px-3 py-2">
          <Button
            variant="outline"
            size="sm"
            text={t`Previous`}
            disabled={page <= 1 || isPending}
            onClick={() =>
              setQuery({ qaPage: String(page - 1), qaThread: null })
            }
          />
          <span className="text-muted-foreground text-xs">
            {t`Page ${page} / ${pageCount} · ${conversationsLabel}`}
          </span>
          <Button
            variant="outline"
            size="sm"
            text={t`Next`}
            disabled={page >= pageCount || isPending}
            onClick={() =>
              setQuery({ qaPage: String(page + 1), qaThread: null })
            }
          />
        </div>
      ) : null}
    </div>
  );

  const askerHistoryCount = askerHistory.length;
  const historyLabel =
    typeof askerHistoryTotal === "number" &&
    askerHistoryTotal > askerHistoryCount
      ? t`History (${askerHistoryCount} of ${askerHistoryTotal})`
      : t`History (${askerHistoryCount})`;

  const threadColumn = (
    <div
      className={cn(
        "flex min-h-0 min-w-0 flex-1 flex-col",
        mobilePanel === "list" && "hidden md:flex",
      )}
    >
      {selectedThreadId && !selectedQuestion ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <p className="text-muted-foreground max-w-sm text-sm">
            {t`This conversation is not on the current page. Change page in the list or clear the selection.`}
          </p>
          <Button
            variant="secondary"
            text={t`Clear selection`}
            onClick={() => setQuery({ qaThread: null })}
          />
        </div>
      ) : selectedQuestion ? (
        <>
          <div className="border-border bg-background flex shrink-0 flex-col gap-3 border-b p-3 md:flex-row md:items-center md:justify-between">
            <div className="flex min-w-0 items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                className="shrink-0 md:hidden"
                icon={<ChevronLeft className="h-4 w-4" />}
                aria-label={t`Back to list`}
                onClick={() => setMobilePanel("list")}
              />
              <div className="min-w-0">
                <p className="text-foreground truncate text-sm font-medium">
                  {askerLabel(selectedQuestion, t)}
                </p>
                <p className="text-muted-foreground truncate text-xs">
                  {questionSnippet(selectedQuestion.question, 100)}
                </p>
              </div>
            </div>
            <div className="border-border/60 -mx-1 flex max-w-full flex-wrap items-center gap-2 overflow-x-auto px-1 pb-1 md:justify-end md:overflow-visible md:pb-0">
              <BadgeDropdown
                value={selectedQuestion.status}
                options={statusOptions}
                onValueChange={(v) => handleUpdateStatus(selectedQuestion, v)}
                disabled={
                  selectedQuestion.publishedAnswer !== null ||
                  isPending ||
                  readOnly
                }
                align="end"
              />
              <BadgeDropdown
                value={selectedQuestion.priority}
                options={priorityOptions}
                onValueChange={(v) => handleUpdatePriority(selectedQuestion, v)}
                disabled={
                  selectedQuestion.publishedAnswer !== null ||
                  isPending ||
                  readOnly
                }
                align="end"
              />
              {selectedQuestion.publishedAnswer !== null ||
              isPending ||
              readOnly ? (
                <Badge variant="outline" className="gap-1">
                  {selectedQuestion.assignedTo
                    ? selectedQuestion.assignedTo.name ||
                      selectedQuestion.assignedTo.email
                    : t`Unassigned`}
                  <Lock className="h-3 w-3 opacity-70" />
                </Badge>
              ) : (
                <AssignedToSelector
                  value={
                    selectedQuestion.assignedTo
                      ? selectedQuestion.assignedTo.id
                      : "unassigned"
                  }
                  options={memberOptions}
                  align="start"
                  onSearchChange={setMemberSearch}
                  onValueChange={(newValue) => {
                    handleUpdateAssignedTo(
                      selectedQuestion,
                      newValue === "unassigned" ? null : newValue,
                    );
                  }}
                  className={
                    selectedQuestion.assignedTo
                      ? "bg-info/10 text-info"
                      : "bg-muted text-muted-foreground"
                  }
                />
              )}
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-1">
                    <Switch
                      checked={
                        selectedQuestion.isPublished &&
                        selectedQuestion.draftAnswer === null
                      }
                      onCheckedChange={(checked: boolean) => {
                        if (selectedQuestion.draftAnswer) {
                          setResponseQuestion({
                            id: selectedQuestion.id,
                            question: selectedQuestion.question,
                            draftAnswerId: selectedQuestion.draftAnswer.id,
                            draftAnswer: selectedQuestion.draftAnswer.answer,
                            isViewerQuestion: selectedQuestion.viewer !== null,
                          });
                        } else if (checked !== selectedQuestion.isPublished) {
                          handleTogglePublish(selectedQuestion);
                        }
                      }}
                      disabled={isPending || readOnly}
                    />
                    <span className="text-muted-foreground text-xs">{t`FAQ`}</span>
                  </div>
                </TooltipTrigger>
                <TooltipContent>{t`Published to visitor FAQ`}</TooltipContent>
              </Tooltip>
              {!readOnly ? (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    text={t`Reply`}
                    onClick={() => {
                      setResponseQuestion({
                        id: selectedQuestion.id,
                        question: selectedQuestion.question,
                        draftAnswerId: selectedQuestion.draftAnswer?.id,
                        draftAnswer: selectedQuestion.draftAnswer?.answer,
                        isViewerQuestion: selectedQuestion.viewer !== null,
                      });
                    }}
                    disabled={
                      isPending ||
                      (selectedQuestion._count.answers > 0 &&
                        selectedQuestion.status === "CLOSED")
                    }
                  />
                  <Button
                    variant="ghost-destructive-subtle"
                    size="icon"
                    icon={<Trash2 className="h-4 w-4" />}
                    aria-label={t`Delete question`}
                    onClick={() => setDeleteQuestionId(selectedQuestion.id)}
                    disabled={isPending}
                  />
                </>
              ) : null}
            </div>
          </div>

          {askerHistory.length > 1 ? (
            <div className="border-border bg-muted/10 shrink-0 border-b px-3 py-2">
              <p className="text-muted-foreground mb-2 text-xs">
                {historyLabel}
              </p>
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                {askerHistory.map((roomQuestion: RoomQuestion) => {
                  const active = roomQuestion.id === selectedThreadId;
                  return (
                    <div
                      key={roomQuestion.id}
                      onClick={() => selectThread(roomQuestion.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          selectThread(roomQuestion.id);
                        }
                      }}
                      role="button"
                      tabIndex={0}
                      className={cn(
                        "border-border hover:bg-muted/40 flex max-w-[320px] min-w-[220px] shrink-0 flex-col gap-1 rounded-md border px-2.5 py-2 text-left",
                        active && "bg-muted/50",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge
                          variant={QA_STATUS_VARIANTS[roomQuestion.status]}
                          size="xs"
                          className="text-xs"
                        >
                          {statusOptions.find(
                            (statusOption) =>
                              statusOption.value === roomQuestion.status,
                          )?.label ?? roomQuestion.status}
                        </Badge>
                        <FormattedDateTime
                          date={roomQuestion.createdAt}
                          className="text-muted-foreground shrink-0 text-xs"
                        />
                      </div>
                      <p className="text-muted-foreground line-clamp-2 text-xs">
                        {questionSnippet(roomQuestion.question, 120)}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          <QuestionThreadDialog
            key={selectedQuestion.id}
            variant="embedded"
            isOpen
            onClose={() => setQuery({ qaThread: null })}
            questionId={selectedQuestion.id}
            dataRoomId={dataRoomId}
            organizationSlug={organizationSlug}
            organizationId={organizationId}
            className="min-h-0 flex-1"
            onShowDraft={(qId, qText, draftId, draftText, isViewerQ) => {
              setResponseQuestion({
                id: qId,
                question: qText,
                draftAnswerId: draftId,
                draftAnswer: draftText,
                isViewerQuestion: isViewerQ,
              });
            }}
          />
        </>
      ) : (
        <QuestionThreadDialog
          key="empty"
          variant="embedded"
          isOpen
          onClose={() => {}}
          questionId=""
          dataRoomId={dataRoomId}
          organizationSlug={organizationSlug}
          organizationId={organizationId}
        />
      )}
    </div>
  );

  return (
    <>
      {error ? (
        <DataTableErrorBanner
          error={error}
          hasRows={questions.length > 0}
          fallback={t`Questions could not be loaded.`}
          onRetry={onRetry}
        />
      ) : null}
      {isLoading ? (
        <span role="status" className="sr-only">
          {t`Loading questions…`}
        </span>
      ) : null}
      {selectedThreadId && selectedQuestion && mobilePanel === "list" && (
        <div className="border-border bg-primary/5 mb-2 flex items-center justify-between gap-2 rounded-lg border px-3 py-2 md:hidden">
          <span className="text-foreground min-w-0 flex-1 truncate text-xs">
            <span className="text-muted-foreground">{t`Selected:`} </span>
            {askerLabel(selectedQuestion, t)}
          </span>
          <Button
            variant="secondary"
            size="sm"
            className="shrink-0"
            text={t`Open thread`}
            onClick={() => setMobilePanel("thread")}
          />
        </div>
      )}
      <div
        aria-busy={isLoading || isFetching || undefined}
        className="border-border bg-card flex h-full min-h-0 min-h-[min(60svh,36rem)] w-full flex-1 flex-col overflow-hidden rounded-lg border md:flex-row"
      >
        {listColumn}
        {threadColumn}
      </div>

      <DeleteQuestionDialogs
        deleteQuestionId={deleteQuestionId}
        onDeleteQuestionIdChange={setDeleteQuestionId}
        onDelete={handleDelete}
      />

      {responseQuestion ? (
        <SendResponseDialog
          isOpen
          onClose={() => setResponseQuestion(null)}
          onSuccess={() => setResponseQuestion(null)}
          questionId={responseQuestion.id}
          question={responseQuestion.question}
          draftAnswerId={responseQuestion.draftAnswerId}
          draftAnswer={responseQuestion.draftAnswer}
          isViewerQuestion={responseQuestion.isViewerQuestion}
          dataRoomId={dataRoomId}
          organizationId={organizationId}
          organizationSlug={organizationSlug}
        />
      ) : null}
    </>
  );
}
