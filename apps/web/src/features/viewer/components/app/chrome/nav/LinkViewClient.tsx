"use client";

import * as React from "react";
import { useEffect } from "react";

import { ViewerBrandKitProvider } from "@/features/viewer/components/app/branding";
import { CollectView } from "@/features/viewer/components/app/panels/CollectView";
import { DataroomLinkView } from "@/features/viewer/components/app/viewer/lists/DataroomLinkView";
import { DocumentLinkView } from "@/features/viewer/components/app/viewer/lists/DocumentLinkView";
import { rememberAnalyticsProof } from "@/lib/tracking/analyticsProofStore";
import { syncAnalyticsProofCookie } from "@/lib/tracking/syncAnalyticsProofCookie";
import {
  startAssetRemint,
  syncViewAssetCookie,
} from "@/lib/tracking/syncViewAssetCookie";

import type { LinkViewSharedProps } from "./linkViewProps";

export function LinkViewClient(props: LinkViewSharedProps) {
  const link = props.link;
  const assetToken = props.initialViewData?.viewAssetToken ?? null;

  rememberAnalyticsProof(props.initialViewData?.viewId, props.analyticsProof);

  useEffect(() => {
    syncAnalyticsProofCookie(props.analyticsProof);
  }, [props.analyticsProof]);

  useEffect(() => {
    syncViewAssetCookie(link.id, assetToken);
    return startAssetRemint(link.id);
  }, [link.id, assetToken]);

  let body: React.ReactNode;
  if (link.linkType === "FILE_REQUEST_LINK") {
    body = <CollectView {...props} />;
  } else if (link.linkType === "DATAROOM_LINK") {
    body = <DataroomLinkView {...props} />;
  } else {
    body = <DocumentLinkView {...props} />;
  }

  return (
    <ViewerBrandKitProvider
      brandKit={props.brandKit}
      colorSchemeHint={props.colorSchemeHint ?? null}
    >
      {body}
    </ViewerBrandKitProvider>
  );
}
