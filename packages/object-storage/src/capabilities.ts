import { defaultPathStyle, type StorageProvider } from "./providers.js";

type StorageCapabilities = {
  supportsSseKms: boolean;
  alwaysPathStyle: boolean;
};

const MATRIX: Record<StorageProvider, { supportsSseKms: boolean }> = {
  aws_s3: { supportsSseKms: true },
  cloudflare_r2: { supportsSseKms: false },
  digitalocean_spaces: { supportsSseKms: false },
  minio: { supportsSseKms: false },
  backblaze: { supportsSseKms: false },
  wasabi: { supportsSseKms: false },
  linode: { supportsSseKms: false },
  vultr: { supportsSseKms: false },
  scaleway: { supportsSseKms: false },
  hetzner: { supportsSseKms: false },
};

export function capabilitiesFor(
  provider: StorageProvider,
): StorageCapabilities {
  // Widened to honor the runtime guard below for untyped JS callers.
  const base = MATRIX[provider] as { supportsSseKms: boolean } | undefined;
  if (!base) throw new Error(`Unknown storage provider: ${provider}`);
  return {
    supportsSseKms: base.supportsSseKms,
    alwaysPathStyle: defaultPathStyle(provider),
  };
}
