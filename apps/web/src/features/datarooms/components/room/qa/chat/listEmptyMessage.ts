export interface QAChatEmptyLabels {
  noQuestionsTitle: string;
  noQuestionsHint: string;
  noPageTitle: string;
  noPageHint: string;
  noMatchesTitle: string;
  noMatchesHint: string;
}

/** Never show empty states while loading or after a failed read; both have their own affordances. */
export function qaEmptyMessage({
  isLoading,
  hasError,
  questionsCount,
  total,
  filteredGroupCount,
  labels,
}: {
  isLoading: boolean;
  hasError: boolean;
  questionsCount: number;
  total: number;
  filteredGroupCount: number;
  labels: QAChatEmptyLabels;
}): { title: string; hint: string } | null {
  if (isLoading || hasError) return null;

  if (questionsCount === 0) {
    return total === 0
      ? { title: labels.noQuestionsTitle, hint: labels.noQuestionsHint }
      : { title: labels.noPageTitle, hint: labels.noPageHint };
  }

  if (filteredGroupCount === 0) {
    return { title: labels.noMatchesTitle, hint: labels.noMatchesHint };
  }

  return null;
}
