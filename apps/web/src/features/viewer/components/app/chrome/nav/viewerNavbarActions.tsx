"use client";

import {
  Download,
  Home,
  Link as LinkIcon,
  Maximize2,
  MessageSquarePlus,
  Minimize2,
  ZoomIn,
  ZoomOut,
} from "@hvelv/ui/components/icons";

import type { ViewerNavbarAction } from "@/features/viewer/components/app/chrome/nav/ViewNavbar";
import { useViewerMessages } from "@/features/viewer/components/app/hooks/data/useViewerMessages";

type ViewerMessages = ReturnType<typeof useViewerMessages>;

function buildHomeAction(
  homeUrl: string,
  messages: Pick<ViewerMessages, "home" | "backToHome">,
): ViewerNavbarAction {
  return {
    id: "home",
    href: homeUrl,
    label: messages.home,
    icon: <Home className="size-4" />,
    tooltip: messages.backToHome,
  };
}

function buildAskQuestionAction(
  onClick: () => void,
  messages: Pick<ViewerMessages, "askQuestion" | "askQuestionTooltip">,
): ViewerNavbarAction {
  return {
    id: "ask-question",
    label: messages.askQuestion,
    icon: <MessageSquarePlus className="size-4" />,
    onClick,
    variant: "secondary",
    tooltip: messages.askQuestionTooltip,
    shortcut: "⌘K",
  };
}

function buildZoomInAction(options: {
  onClick: () => void;
  zoom: number;
  zoomMax: number;
  cmdKey: string;
  messages: Pick<ViewerMessages, "zoomIn" | "zoomInTooltip">;
}): ViewerNavbarAction {
  return {
    id: "zoom-in",
    label: options.messages.zoomIn,
    icon: <ZoomIn className="size-4" />,
    onClick: options.onClick,
    variant: "secondary",
    tooltip: options.messages.zoomInTooltip,
    shortcut: `${options.cmdKey} +`,
    isActive: options.zoom >= options.zoomMax,
  };
}

function buildZoomOutAction(options: {
  onClick: () => void;
  zoom: number;
  zoomMin: number;
  cmdKey: string;
  messages: Pick<ViewerMessages, "zoomOut" | "zoomOutTooltip">;
}): ViewerNavbarAction {
  return {
    id: "zoom-out",
    label: options.messages.zoomOut,
    icon: <ZoomOut className="size-4" />,
    onClick: options.onClick,
    variant: "secondary",
    tooltip: options.messages.zoomOutTooltip,
    shortcut: `${options.cmdKey} -`,
    isActive: options.zoom <= options.zoomMin,
  };
}

export function buildFullscreenAction(options: {
  isFullscreen: boolean;
  onToggle: () => void;
  hidden?: boolean | undefined;
  messages: Pick<
    ViewerMessages,
    | "fullscreen"
    | "exitFullscreen"
    | "enterFullscreen"
    | "exitFullscreenTooltip"
  >;
}): ViewerNavbarAction {
  return {
    id: "fullscreen",
    hidden: options.hidden === true,
    label: options.isFullscreen
      ? options.messages.exitFullscreen
      : options.messages.fullscreen,
    icon: options.isFullscreen ? (
      <Minimize2 className="h-4 w-4" />
    ) : (
      <Maximize2 className="h-4 w-4" />
    ),
    onClick: options.onToggle,
    variant: "secondary",
    tooltip: options.isFullscreen
      ? options.messages.exitFullscreenTooltip
      : options.messages.enterFullscreen,
  };
}

export function buildDownloadAction(options: {
  onClick: () => void;
  tooltip: string;
  messages: Pick<ViewerMessages, "download">;
  disabled?: boolean | undefined;
}): ViewerNavbarAction {
  return {
    id: "download",
    label: options.messages.download,
    icon: <Download className="size-4" />,
    onClick: options.onClick,
    variant: "secondary",
    tooltip: options.tooltip,
    disabled: options.disabled,
  };
}

function buildLinksAction(options: {
  onClick: () => void;
  cmdKey: string;
  messages: Pick<ViewerMessages, "links" | "viewAllLinks">;
}): ViewerNavbarAction {
  return {
    id: "links",
    label: options.messages.links,
    icon: <LinkIcon className="size-4" />,
    onClick: options.onClick,
    variant: "secondary",
    tooltip: options.messages.viewAllLinks,
    shortcut: `${options.cmdKey} L`,
  };
}

export function buildRoomNavActions(options: {
  dataRoomId?: string | undefined;
  homeUrl: string;
  enableQA?: boolean | undefined;
  onAskQuestion?: (() => void) | undefined;
  includeAskQuestion?: boolean | undefined;
  messages: Pick<
    ViewerMessages,
    "home" | "backToHome" | "askQuestion" | "askQuestionTooltip"
  >;
}): ViewerNavbarAction[] {
  const actions: ViewerNavbarAction[] = [];

  if (options.dataRoomId) {
    actions.push(buildHomeAction(options.homeUrl, options.messages));
  }

  if (
    options.dataRoomId &&
    options.enableQA &&
    options.includeAskQuestion !== false &&
    options.onAskQuestion
  ) {
    actions.push(
      buildAskQuestionAction(options.onAskQuestion, options.messages),
    );
  }

  return actions;
}

export function buildZoomFullscreenToolbar(options: {
  zoomIn: () => void;
  zoomOut: () => void;
  zoom: number;
  zoomMin: number;
  zoomMax: number;
  cmdKey: string;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  fullscreenBlocked?: boolean | undefined;
  messages: Pick<
    ViewerMessages,
    | "zoomIn"
    | "zoomInTooltip"
    | "zoomOut"
    | "zoomOutTooltip"
    | "fullscreen"
    | "exitFullscreen"
    | "enterFullscreen"
    | "exitFullscreenTooltip"
    | "download"
    | "links"
    | "viewAllLinks"
  >;
  allowDownload?: boolean | undefined;
  onDownload?: (() => void) | undefined;
  downloadTooltip?: string | undefined;
  isDownloading?: boolean | undefined;
  includeLinks?: boolean | undefined;
  onOpenLinks?: (() => void) | undefined;
}): ViewerNavbarAction[] {
  const actions = [
    ...buildZoomToolbarActions({
      zoomIn: options.zoomIn,
      zoomOut: options.zoomOut,
      zoom: options.zoom,
      zoomMin: options.zoomMin,
      zoomMax: options.zoomMax,
      cmdKey: options.cmdKey,
      messages: options.messages,
    }),
    buildFullscreenAction({
      isFullscreen: options.isFullscreen,
      hidden: options.fullscreenBlocked,
      onToggle: options.onToggleFullscreen,
      messages: options.messages,
    }),
  ];

  if (options.allowDownload && options.onDownload) {
    actions.push(
      buildDownloadAction({
        onClick: options.onDownload,
        tooltip: options.downloadTooltip ?? options.messages.download,
        messages: options.messages,
        disabled: options.isDownloading,
      }),
    );
  }

  if (options.includeLinks && options.onOpenLinks) {
    actions.push(
      buildLinksAction({
        onClick: options.onOpenLinks,
        cmdKey: options.cmdKey,
        messages: {
          links: options.messages.links,
          viewAllLinks: options.messages.viewAllLinks,
        },
      }),
    );
  }

  return actions;
}

export function buildZoomToolbarActions(options: {
  zoomIn: () => void;
  zoomOut: () => void;
  zoom: number;
  zoomMin: number;
  zoomMax: number;
  cmdKey: string;
  messages: Pick<
    ViewerMessages,
    "zoomIn" | "zoomInTooltip" | "zoomOut" | "zoomOutTooltip"
  >;
}): ViewerNavbarAction[] {
  return [
    buildZoomInAction({
      onClick: options.zoomIn,
      zoom: options.zoom,
      zoomMax: options.zoomMax,
      cmdKey: options.cmdKey,
      messages: options.messages,
    }),
    buildZoomOutAction({
      onClick: options.zoomOut,
      zoom: options.zoom,
      zoomMin: options.zoomMin,
      cmdKey: options.cmdKey,
      messages: options.messages,
    }),
  ];
}
