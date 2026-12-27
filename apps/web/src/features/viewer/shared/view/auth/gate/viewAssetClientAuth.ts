/** Headers for XHR view-asset calls - Bearer preferred; cookie covers remints. */
export function viewAssetAuthHeaders(
  assetToken?: string | null,
): Record<string, string> {
  if (!assetToken) return {};
  return { Authorization: `Bearer ${assetToken}` };
}
