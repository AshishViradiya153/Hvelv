"use client";

import { useRef, useState } from "react";

import type { FileProgress, FilterType } from "./fileProgress";

export function useUploadProgressState() {
  const [isMinimized, setIsMinimized] = useState(false);
  const [files, setFiles] = useState<FileProgress[]>([]);
  const [cancelledFiles, setCancelledFiles] = useState<FileProgress[]>([]);
  const [overallProgress, setOverallProgress] = useState(0);
  const [filter, setFilter] = useState<FilterType>("all");
  const [uploadSpeed, setUploadSpeed] = useState<number | null>(null);
  const speedSamplesRef = useRef<{ bytes: number; timestamp: number }[]>([]);

  return {
    isMinimized,
    setIsMinimized,
    files,
    setFiles,
    cancelledFiles,
    setCancelledFiles,
    overallProgress,
    setOverallProgress,
    filter,
    setFilter,
    uploadSpeed,
    setUploadSpeed,
    speedSamplesRef,
  };
}
