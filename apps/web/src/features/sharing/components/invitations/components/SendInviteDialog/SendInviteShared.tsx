"use client";

import * as React from "react";
import { Plural, Trans } from "@lingui/react/macro";

import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@hvelv/ui/components/resizable";
import { useIsMobile } from "@hvelv/ui/hooks/useMobile";

import type { InviteValues } from "@/features/sharing/shared/invitations/templates/inviteForm.ts";

export function SharingLine({ contentName }: { contentName: string }) {
  return (
    <p className="text-muted-foreground truncate text-sm">
      <Trans>Sharing</Trans>:{" "}
      <span className="text-foreground">{contentName}</span>
    </p>
  );
}

export function InviteSecuritySummary({
  distributionMode,
  restrictOnly,
  recipientCount,
}: {
  distributionMode: InviteValues["distributionMode"];
  restrictOnly: boolean;
  recipientCount: number;
}) {
  if (distributionMode === "PER_RECIPIENT_LINK") {
    return (
      <p className="text-foreground text-sm">
        <Trans>
          Each recipient gets a private link. The parent link is also locked to
          these emails with verification required.
        </Trans>
      </p>
    );
  }

  if (restrictOnly) {
    return (
      <p className="text-foreground text-sm">
        <Plural
          value={recipientCount}
          one="Only this recipient can access. Their email is added to the allow list and must verify via code."
          other="Only these recipients can access. Their emails are added to the allow list and must verify via code."
        />
      </p>
    );
  }

  return (
    <p className="text-muted-foreground text-sm">
      <Trans>
        Anyone with the link URL may be able to access this content.
      </Trans>
    </p>
  );
}

export type StepSplitPanelGroupProps = {
  onLayoutChange: () => void;
  onLayoutChanged: () => void;
};

export type StepSplitHandleProps = {
  onPointerDown: () => void;
};

export function StepSplit({
  children,
  preview,
  panelGroupProps,
  handleProps,
}: {
  children: React.ReactNode;
  preview: React.ReactNode;
  panelGroupProps: StepSplitPanelGroupProps;
  handleProps: StepSplitHandleProps;
}) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return <div className="space-y-4">{children}</div>;
  }

  return (
    <ResizablePanelGroup
      id="invite-dialog-split"
      orientation="horizontal"
      className="border-border min-h-[min(40dvh,400px)] w-full min-w-0 rounded-lg border"
      {...panelGroupProps}
    >
      <ResizablePanel
        id="invite-form"
        defaultSize={50}
        minSize={32}
        maxSize={68}
        className="min-h-0"
      >
        <div className="h-full min-h-0 space-y-4 overflow-y-auto p-3">
          {children}
        </div>
      </ResizablePanel>
      <ResizableHandle withHandle {...handleProps} />
      <ResizablePanel
        id="invite-preview"
        defaultSize={50}
        minSize={32}
        className="min-h-0"
      >
        <aside className="bg-muted/20 h-full min-h-0 overflow-hidden">
          {preview}
        </aside>
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}
