import { isVercel } from "@/lib/env/envAccessors";
import { hasUsableTrustedProxyCidrs } from "@/lib/utils/getIp";

/** No usable CIDRs: the header is ignored and client IPs resolve to null. */
export function warnTrustedProxyHeader(): void {
  if (isVercel()) return;
  if (!process.env["TRUSTED_PROXY_HEADER"]?.["trim"]()) return;
  if (hasUsableTrustedProxyCidrs()) return;
  console.error(
    "[env] TRUSTED_PROXY_HEADER is set without usable TRUSTED_PROXY_CIDRS: client IP resolution is disabled. Add your proxy CIDRs, or unset the header where no proxy sets it.",
  );
}
