"use client";

import * as React from "react";

export interface FileDropOptions {
  disabled?: boolean | undefined;
  onDrop: (file: File) => void | Promise<void>;
  onFileSelect?: ((file: File) => void | Promise<void>) | undefined;
}

export interface FileDropReturn {
  isDragging: boolean;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  openPicker: () => void;
  handleDragOver: (e: React.DragEvent) => void;
  handleDragEnter: (e: React.DragEvent) => void;
  handleDragLeave: (e: React.DragEvent) => void;
  handleDrop: (e: React.DragEvent) => void;
  handleFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

export function useFileDrop({
  disabled = false,
  onDrop,
  onFileSelect,
}: FileDropOptions): FileDropReturn {
  const [isDragging, setIsDragging] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const openPicker = React.useCallback(() => {
    if (disabled) return;
    fileInputRef.current?.click();
  }, [disabled]);

  const handleDragOver = React.useCallback(
    (e: React.DragEvent) => {
      if (disabled) return;
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(true);
    },
    [disabled],
  );

  const handleDragEnter = React.useCallback(
    (e: React.DragEvent) => {
      if (disabled) return;
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(true);
    },
    [disabled],
  );

  const handleDragLeave = React.useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragging(false);
  }, []);

  const handleDrop = React.useCallback(
    (e: React.DragEvent) => {
      if (disabled) return;
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      const file = e.dataTransfer.files[0];
      if (!file) return;
      void onDrop(file);
    },
    [disabled, onDrop],
  );

  const handleFileChange = React.useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      void (onFileSelect ?? onDrop)(file);
    },
    [onDrop, onFileSelect],
  );

  return {
    isDragging,
    fileInputRef: fileInputRef,
    openPicker,
    handleDragOver,
    handleDragEnter,
    handleDragLeave,
    handleDrop,
    handleFileChange,
  };
}
