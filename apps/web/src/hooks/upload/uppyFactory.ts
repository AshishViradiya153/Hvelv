import Uppy, { debugLogger } from "@uppy/core";
import Tus from "@uppy/tus";

import { orgScopedApiUrl, withSlug } from "@hvelv/shared/lib/orgSlugResolution";
import { stripUndefined } from "@hvelv/ui/lib/stripUndefined";

import { mergeRestrictions } from "@/lib/utils/upload/uppyLimits";

import { tusTransport } from "./tusTransport";
import type { UploadBody, UploadMeta } from "./uppyContext";

const TUS_PATH = "/api/upload/tus";

export interface UppyInstanceOptions {
  restrictions?: Parameters<typeof mergeRestrictions>[0] | undefined;
  allowMultipleUploads?: boolean | undefined;
  allowMultipleUploadBatches?: boolean | undefined;
  autoProceed?: boolean | undefined;
}

export type UppyOrganizationHost = {
  getPlugin: (
    name: string,
  ) =>
    | { setOptions?: ((options: { endpoint: string }) => void) | undefined }
    | undefined;
  setMeta?: ((meta: Record<string, unknown>) => void) | undefined;
};

export type UppyOrg = {
  id: string;
  slug: string;
};

export function bindUppyOrg(
  uppy: UppyOrganizationHost,
  organization: UppyOrg | null | undefined,
): void {
  if (!organization?.id || !organization.slug.trim()) return;
  const slug = organization.slug.trim();
  uppy.getPlugin("Tus")?.setOptions?.({
    endpoint: orgScopedApiUrl(TUS_PATH, slug),
  });
  // Routing resolves server-side; client hints would go stale on reconnect.
  uppy.setMeta?.({
    organizationId: organization.id,
  });
}

export function createUppyInstance(
  options: UppyInstanceOptions = {},
  instanceId?: string | undefined,
) {
  const restrictions = mergeRestrictions(options.restrictions);

  return new Uppy<UploadMeta, UploadBody>({
    ...(instanceId ? { id: instanceId } : {}),
    logger: debugLogger,
    restrictions: stripUndefined(restrictions),
    autoProceed: options.autoProceed ?? false,
    // `allowMultipleUploads` is the deprecated Uppy alias; fold it into batches.
    allowMultipleUploadBatches:
      options.allowMultipleUploadBatches ??
      options.allowMultipleUploads ??
      true,
  }).use(Tus, tusTransport(withSlug(TUS_PATH)));
}
