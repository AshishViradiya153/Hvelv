import "server-only";

export type TeamDownloadOptions = {
  emailOptIn: boolean;
};

export function readDownloadOptions(
  body: Record<string, unknown>,
): TeamDownloadOptions {
  return {
    emailOptIn: body["emailOptIn"] !== false,
  };
}
