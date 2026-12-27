const CLAMP_FEATURES = [
  "linkNotify",
  "emailAuthenticated",
  "collect",
  "linkSecure",
  "screenFencing",
  "oneClickNda",
  "indexFile",
  "documentSearch",
  "docLinkDomain",
  "roomLinkDomain",
  "linkSlug",
  "pauseWhenMuted",
  "disableSpeedChange",
  "disableFastForward",
] as const;

export type ClampPlanFeature = (typeof CLAMP_FEATURES)[number];

export function linkDomainFeature(
  isDataroomLink: boolean,
): "roomLinkDomain" | "docLinkDomain" {
  return isDataroomLink ? "roomLinkDomain" : "docLinkDomain";
}

export type ClampOptions = { dataroomLink?: boolean | undefined };

export function linkFeatClampPatch(
  locked: (feature: ClampPlanFeature) => boolean,
  opts?: ClampOptions,
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  if (locked("linkNotify")) {
    patch["enableNotification"] = false;
    patch["expiresAt"] = undefined;
    patch["enableCustomMetaTag"] = false;
  }
  if (locked("emailAuthenticated")) {
    patch["emailAuthenticated"] = false;
  }
  if (locked("linkSecure")) {
    patch["enableScreenshotProtection"] = false;
    patch["enableWatermark"] = false;
    patch["enableAllowList"] = false;
    patch["enableDenyList"] = false;
  }
  if (locked("collect")) {
    patch["viewerUploadEnabled"] = false;
  }
  if (locked("screenFencing")) {
    patch["enableScreenFencing"] = false;
  }
  if (locked("oneClickNda")) {
    patch["enableAgreement"] = false;
    patch["agreementId"] = undefined;
    patch["agreementDocumentId"] = null;
  }
  if (locked("indexFile")) {
    patch["enableIndexFile"] = false;
  }
  if (locked("documentSearch")) {
    patch["enableSearch"] = false;
  }
  if (locked(linkDomainFeature(opts?.dataroomLink === true))) {
    patch["domainId"] = undefined;
  }
  if (locked("linkSlug")) {
    patch["key"] = undefined;
  }
  if (locked("pauseWhenMuted")) {
    patch["pauseWhenMuted"] = false;
  }
  if (locked("disableSpeedChange")) {
    patch["disablePlaybackSpeedChange"] = false;
  }
  if (locked("disableFastForward")) {
    patch["disableFastForward"] = false;
  }
  return patch;
}

export function linkFeatClampActive(
  locked: (feature: ClampPlanFeature) => boolean,
  opts?: ClampOptions,
): boolean {
  const domain = linkDomainFeature(opts?.dataroomLink === true);
  return CLAMP_FEATURES.some((feature) =>
    feature === "docLinkDomain" || feature === "roomLinkDomain"
      ? feature === domain && locked(feature)
      : locked(feature),
  );
}

export function clampLinkFeatures<T extends object>(
  values: T,
  locked: (feature: ClampPlanFeature) => boolean,
  opts?: ClampOptions,
): T {
  const patch = linkFeatClampPatch(locked, opts);
  if (Object.keys(patch).length === 0) return values;

  const next: T = { ...values };
  let changed = false;
  for (const [key, value] of Object.entries(patch)) {
    if (!(key in next)) continue;
    if (Object.is(next[key as keyof T], value)) continue;
    Object.assign(next, { [key]: value });
    changed = true;
  }
  return changed ? next : values;
}
