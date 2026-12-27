"use client";

import * as React from "react";

export type ViewerSession = {
  linkId: string;
  documentId?: string | undefined;
  dataRoomId?: string | undefined;
  organizationId?: string | undefined;
  viewId?: string | undefined;
  viewAssetToken?: string | null | undefined;
  viewerId?: string | null | undefined;
  viewerEmail?: string | null | undefined;
  previewToken?: string | null | undefined;
  domain?: string | null | undefined;
  domainKey?: string | null | undefined;
  isPreview: boolean;
  allowDownload?: boolean | undefined;
  enableSearch?: boolean | undefined;
  enableQA?: boolean | undefined;
  enableScreenFencing?: boolean | undefined;
};

const ViewerSessionContext = React.createContext<ViewerSession | null>(null);

export function ViewerSessionProvider({
  value,
  children,
}: {
  value: ViewerSession;
  children: React.ReactNode;
}) {
  const memo = React.useMemo<ViewerSession>(
    () => ({
      linkId: value.linkId,
      documentId: value.documentId,
      dataRoomId: value.dataRoomId,
      organizationId: value.organizationId,
      viewId: value.viewId,
      viewAssetToken: value.viewAssetToken,
      viewerId: value.viewerId,
      viewerEmail: value.viewerEmail,
      previewToken: value.previewToken,
      domain: value.domain,
      domainKey: value.domainKey,
      isPreview: value.isPreview,
      allowDownload: value.allowDownload,
      enableSearch: value.enableSearch,
      enableQA: value.enableQA,
      enableScreenFencing: value.enableScreenFencing,
    }),
    [
      value.linkId,
      value.documentId,
      value.dataRoomId,
      value.organizationId,
      value.viewId,
      value.viewAssetToken,
      value.viewerId,
      value.viewerEmail,
      value.previewToken,
      value.domain,
      value.domainKey,
      value.isPreview,
      value.allowDownload,
      value.enableSearch,
      value.enableQA,
      value.enableScreenFencing,
    ],
  );

  return (
    <ViewerSessionContext.Provider value={memo}>
      {children}
    </ViewerSessionContext.Provider>
  );
}

export function useOptionalViewerSession(): ViewerSession | null {
  return React.useContext(ViewerSessionContext);
}

export function useViewerSession(): ViewerSession {
  const ctx = React.useContext(ViewerSessionContext);
  if (!ctx) {
    throw new Error(
      "useViewerSession must be used within <ViewerSessionProvider>",
    );
  }
  return ctx;
}
