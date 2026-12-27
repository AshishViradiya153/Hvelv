import { useCallback, useState } from "react";

export interface PdfPageNumberReturn {
  totalPages: number | null;
  currentPage: number;
  isLoading: boolean;
  error: Error | null;
  setTotalPages: (pageCount: number | null) => void;
  setIsLoading: (loading: boolean) => void;
  setError: (error: Error | null) => void;
  setCurrentPage: (page: number) => void;
  nextPage: () => void;
  previousPage: () => void;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  reset: () => void;
}

export const usePdfPageNumber = (): PdfPageNumberReturn => {
  const [totalPages, setTotalPagesState] = useState<number | null>(null);
  const [currentPage, setCurrentPageState] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const setTotalPages = useCallback((pageCount: number | null) => {
    setTotalPagesState(
      pageCount !== null && Number.isInteger(pageCount) && pageCount > 0
        ? pageCount
        : null,
    );
    setCurrentPageState(1);
  }, []);

  const setCurrentPage = useCallback(
    (page: number) => {
      if (
        totalPages &&
        Number.isInteger(page) &&
        page >= 1 &&
        page <= totalPages
      ) {
        setCurrentPageState(page);
      }
    },
    [totalPages],
  );

  const nextPage = useCallback(() => {
    if (totalPages && currentPage < totalPages) {
      setCurrentPageState((previous) => previous + 1);
    }
  }, [currentPage, totalPages]);

  const previousPage = useCallback(() => {
    if (currentPage > 1) {
      setCurrentPageState((previous) => previous - 1);
    }
  }, [currentPage]);

  const reset = useCallback(() => {
    setTotalPagesState(null);
    setCurrentPageState(1);
    setIsLoading(false);
    setError(null);
  }, []);

  return {
    totalPages,
    currentPage,
    isLoading,
    error,
    setTotalPages,
    setIsLoading,
    setError,
    setCurrentPage,
    nextPage,
    previousPage,
    hasNextPage: totalPages ? currentPage < totalPages : false,
    hasPreviousPage: currentPage > 1,
    reset,
  };
};
