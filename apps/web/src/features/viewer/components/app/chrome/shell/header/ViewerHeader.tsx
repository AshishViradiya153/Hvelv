"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";

import { useViewerChrome } from "@/features/viewer/components/app/chrome/nav/viewerChrome";
import {
  ViewNavbar,
  type ViewerNavbarAction,
} from "@/features/viewer/components/app/chrome/nav/ViewNavbar";
import type { ViewerNavbarState } from "@/features/viewer/components/app/hooks/nav/useViewerNavbar";
import { ReportHeaderButton } from "@/features/viewer/components/app/viewer/report/ReportButton";

const EMPTY_ACTIONS: ViewerNavbarAction[] = [];

interface ViewerHeaderProps {
  navbar: ViewerNavbarState;
  actions?: ViewerNavbarAction[] | undefined;
  badge?: React.ReactNode | undefined;
  mobileMenuButton?:
    | {
        onClick: () => void;
        label?: string | undefined;
      }
    | undefined;
  className?: string | undefined;
  containerClassName?: string | undefined;
  host?: boolean | undefined;
}

export function ViewerHeader({
  navbar,
  actions = EMPTY_ACTIONS,
  badge,
  mobileMenuButton,
  className,
  containerClassName,
  host = false,
}: ViewerHeaderProps) {
  const { t } = useLingui();
  const chrome = useViewerChrome();
  const hosted = !host && chrome != null;

  const actionsWithReport = React.useMemo<ViewerNavbarAction[]>(() => {
    if (actions.some((action) => action.id === "report")) return actions;
    return [
      ...actions,
      { id: "report", label: t`Report`, node: <ReportHeaderButton /> },
    ];
  }, [actions, t]);

  React.useLayoutEffect(() => {
    if (!hosted) return;
    chrome.setSlot({
      actions: actionsWithReport,
      badge,
      mobileMenuButton,
    });
    return () => {
      chrome.setSlot(null);
    };
  }, [hosted, chrome, actionsWithReport, badge, mobileMenuButton]);

  if (hosted) {
    return null;
  }

  const { logo, navigationActions } = navbar;
  const mergedActions = [...navigationActions, ...actionsWithReport];

  return (
    <ViewNavbar
      logo={logo}
      actions={mergedActions}
      badge={badge}
      mobileMenuButton={mobileMenuButton}
      className={className}
      containerClassName={containerClassName}
    />
  );
}
