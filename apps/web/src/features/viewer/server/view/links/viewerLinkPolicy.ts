import "server-only";

import { featureAllowed } from "@/features/billing/server";

export type ViewerLinkPolicyFields = {
  enableWatermark: boolean | null;
  enableScreenshotProtection: boolean | null;
  enableScreenFencing?: boolean | null | undefined;
  enableSearch: boolean | null;
  allowDownload: boolean | null;
};

export type OpenDocViewerCapabilities = {
  allowDownload: boolean;
  enableSearch: boolean;
  enableScreenshotProtection: boolean;
  enableScreenFencing: boolean;
  enableQA: boolean;
};

function viewerPolicyFromLink(link: ViewerLinkPolicyFields) {
  return {
    enableWatermark: Boolean(link.enableWatermark),
    enableScreenshotProtection: Boolean(link.enableScreenshotProtection),
    enableScreenFencing: Boolean(link.enableScreenFencing),
    enableSearch: Boolean(link.enableSearch),
    allowDownload: Boolean(link.allowDownload),
  };
}

function openDocViewerCapabilities(
  link: ViewerLinkPolicyFields,
): OpenDocViewerCapabilities {
  const policy = viewerPolicyFromLink(link);
  return {
    allowDownload: policy.allowDownload,
    enableSearch: policy.enableSearch,
    enableScreenshotProtection: policy.enableScreenshotProtection,
    enableScreenFencing: policy.enableScreenFencing,
    enableQA: false,
  };
}

export async function resolveLinkCapabilities(
  link: ViewerLinkPolicyFields,
  organizationId: string,
): Promise<OpenDocViewerCapabilities> {
  const capabilities = openDocViewerCapabilities(link);

  if (capabilities.enableScreenFencing) {
    capabilities.enableScreenFencing = await featureAllowed(
      organizationId,
      "screenFencing",
    );
  }
  if (capabilities.enableSearch) {
    capabilities.enableSearch = await featureAllowed(
      organizationId,
      "documentSearch",
    );
  }
  return capabilities;
}
