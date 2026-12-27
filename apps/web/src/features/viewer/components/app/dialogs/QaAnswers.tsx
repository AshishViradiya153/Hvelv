"use client";

import { useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { LinkifyText } from "@hvelv/ui/components/linkifyText";

import type { PublishedQA, PublishedQAAnswer } from "@/features/content/server";
import { useQuestionAnswers } from "@/features/datarooms";
import { useViewerSession } from "@/features/viewer/components/app/chrome/shell/boot/ViewerSessionContext";

interface QaAnswersProps {
  dataroomId: string;
  question: PublishedQA;
}

function Answer({ answer }: { answer: PublishedQAAnswer }) {
  return (
    <div className="border-foreground-muted bg-muted/30 rounded-md border-l-2 py-2 pr-2 pl-3">
      <div className="text-muted-foreground max-h-32 overflow-y-auto text-xs *:wrap-break-word *:whitespace-normal">
        <LinkifyText>{answer.answer}</LinkifyText>
      </div>
    </div>
  );
}

/** The remaining answers of a thread, mounted only once the viewer asks. */
function MoreAnswers({ dataroomId, question }: QaAnswersProps) {
  const session = useViewerSession();
  const { linkId, viewAssetToken: assetToken, previewToken } = session;
  const { t } = useLingui();
  const { answers, hasMore, isPending, isLoadingMore, error, loadMore } =
    useQuestionAnswers({
      dataroomId,
      questionId: question.id,
      linkId,
      assetToken,
      previewToken,
      after: question.answersCursor,
    });

  return (
    <>
      {answers.map((answer) => (
        <Answer key={answer.id} answer={answer} />
      ))}

      {isPending ? (
        <p className="text-muted-foreground text-xs">
          <Trans>Loading answers…</Trans>
        </p>
      ) : null}

      {error ? (
        <div className="flex items-center gap-2 text-xs">
          <span className="text-destructive">
            <Trans>Could not load the rest of the answers.</Trans>
          </span>
          <Button
            type="button"
            variant="link"
            className="h-5 text-xs"
            text={t`Try again`}
            onClick={() => void loadMore()}
          />
        </div>
      ) : null}

      {hasMore && !error ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          loading={isLoadingMore}
          disabled={isLoadingMore}
          text={t`Load more answers`}
          onClick={() => void loadMore()}
        />
      ) : null}
    </>
  );
}

/** First page arrives with the list, rest load one at a time so a long thread neither bloats nor hides. */
export function QaAnswers({ dataroomId, question }: QaAnswersProps) {
  const { t } = useLingui();
  const [expanded, setExpanded] = useState(false);
  const answerCount = question.answerCount;
  const remaining = answerCount - question.answers.length;

  return (
    <>
      {question.answers.map((answer) => (
        <Answer key={answer.id} answer={answer} />
      ))}

      {expanded ? (
        <MoreAnswers dataroomId={dataroomId} question={question} />
      ) : remaining > 0 ? (
        <Button
          type="button"
          variant="ghost"
          className="h-6 text-xs"
          text={t`Show all ${answerCount} answers`}
          onClick={() => setExpanded(true)}
        />
      ) : null}
    </>
  );
}
