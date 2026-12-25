"use client";

import * as React from "react";

import { MoveDiagonal2, Undo2, WrapText } from "@hvelv/ui/components/icons";

import { PopoverSelect } from "../../popoverSelect";
import { ViewerDownloadBtn } from "../../viewerDownloadBtn";
import {
  ViewerPreviewToolbar,
  ViewerToolbarIconButton,
  ViewerToolbarSeparator,
  ViewerToolbarZoomControls,
} from "../../viewerToolbar";
import {
  SHEET_VIEWER_ZOOM_OPTIONS,
  type SheetViewerZoomLevel,
} from "../../viewerToolbarZoom";
import { ROW_HEIGHT_PRESETS, type RowHeight } from "../constants";

type CsvViewerToolbarFlags = {
  controlsDisabled: boolean;
  hasCustomWidths: boolean;
  isDownloading: boolean;
  wrapText: boolean;
};

export function CsvViewerToolbar({
  fileName,
  onClose,
  onDownload,
  flags,
  search,
  zoom,
  onZoomChange,
  rowHeight,
  onRowHeightChange,
  onFitColumns,
  onResetColumns,
  onWrapTextChange,
}: {
  fileName?: string | undefined;
  onClose?: (() => void) | undefined;
  onDownload?: (() => void) | undefined;
  flags: CsvViewerToolbarFlags;
  search: React.ReactNode;
  zoom: SheetViewerZoomLevel;
  onZoomChange: (zoom: SheetViewerZoomLevel) => void;
  rowHeight: RowHeight;
  onRowHeightChange: (rowHeight: RowHeight) => void;
  onFitColumns: () => void;
  onResetColumns: () => void;
  onWrapTextChange: (wrapText: boolean) => void;
}) {
  const { controlsDisabled, hasCustomWidths, isDownloading, wrapText } = flags;

  return (
    <ViewerPreviewToolbar
      fileName={fileName}
      srLabel="CSV preview"
      onClose={onClose}
    >
      <ViewerToolbarZoomControls
        options={SHEET_VIEWER_ZOOM_OPTIONS}
        zoom={zoom}
        onZoomChange={onZoomChange}
        disabled={controlsDisabled}
      />
      <ViewerToolbarSeparator />
      <div className="flex flex-none items-center gap-1">
        <PopoverSelect
          options={ROW_HEIGHT_PRESETS.map((preset) => ({
            value: preset.value.toString(),
            label: preset.label,
          }))}
          value={rowHeight.toString()}
          onValueChange={(value) =>
            onRowHeightChange(Number(value) as RowHeight)
          }
          variant="ghost"
          disabled={controlsDisabled}
          align="end"
          ariaLabel="Row size"
          className="w-22 min-w-22 font-normal"
        />
        <ViewerToolbarIconButton
          label="Fit columns"
          icon={<MoveDiagonal2 className="size-4" />}
          disabled={controlsDisabled}
          onClick={onFitColumns}
        />
        <ViewerToolbarIconButton
          label="Reset columns"
          icon={<Undo2 className="size-4" />}
          disabled={controlsDisabled || !hasCustomWidths}
          onClick={onResetColumns}
        />
        <ViewerToolbarIconButton
          label={wrapText ? "Disable wrap text" : "Wrap text"}
          icon={<WrapText className="size-4" />}
          pressed={wrapText}
          disabled={controlsDisabled}
          onClick={() => onWrapTextChange(!wrapText)}
        />
      </div>
      {onDownload ? (
        <>
          <ViewerToolbarSeparator />
          <ViewerDownloadBtn loading={isDownloading} onClick={onDownload} />
        </>
      ) : null}
      <ViewerToolbarSeparator />
      {search}
    </ViewerPreviewToolbar>
  );
}
