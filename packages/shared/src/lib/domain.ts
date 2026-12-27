const DOMAIN_LABEL = "[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?";
const HOSTNAME_REGEX = new RegExp(`^${DOMAIN_LABEL}(\\.${DOMAIN_LABEL})*$`);
const SCHEME_PREFIX = /^[a-z][a-z0-9+.-]*:\/\//;

export function cleanDomain(domain: string): string {
  const trimmed = domain.trim().toLowerCase();
  if (!trimmed) return trimmed;
  if (!SCHEME_PREFIX.test(trimmed) && trimmed.includes("@")) return trimmed;
  const candidate = trimmed.includes("://") ? trimmed : `https://${trimmed}`;
  try {
    const hostname = new URL(candidate).hostname.replace(/\.+$/, "");
    return hostname || trimmed;
  } catch {
    return trimmed;
  }
}

export function normalizeDomain(domain: string): string {
  return cleanDomain(domain).replace(/^www\./, "");
}

function hasRegistryWorthyTld(cleaned: string): boolean {
  const lastLabel = cleaned.slice(cleaned.lastIndexOf(".") + 1);
  return /[a-z-]/.test(lastLabel);
}

export function hasUserinfoAuthority(value: string): boolean {
  const trimmed = value.trim().toLowerCase();
  const noScheme = trimmed.replace(SCHEME_PREFIX, "");
  return Boolean(noScheme.split(/[/?#]/, 1)[0]?.includes("@"));
}

export function isValidHostname(domain: string): boolean {
  if (!domain || typeof domain !== "string") return false;
  if (hasUserinfoAuthority(domain)) return false;
  const cleaned = normalizeDomain(domain);
  if (cleaned.length === 0 || cleaned.length > 253) return false;
  if (!HOSTNAME_REGEX.test(cleaned)) return false;
  if (!cleaned.includes(".")) return false;
  return hasRegistryWorthyTld(cleaned);
}

export function isValidDomainFormat(domain: string): boolean {
  if (!domain || typeof domain !== "string") return false;
  if (hasUserinfoAuthority(domain)) return false;
  const cleaned = normalizeDomain(domain);
  if (/^(hvelv\.io|.*\.hvelv\.io)$/i.test(cleaned)) return false;
  return isValidHostname(cleaned);
}

export function getSubdomain(
  domain: string,
  apexDomain: string,
): string | null {
  const cleaned = cleanDomain(domain);
  const apex = cleanDomain(apexDomain);
  if (!apex) return null;
  if (cleaned === apex) return null;
  const suffix = `.${apex}`;
  if (!cleaned.endsWith(suffix)) return null;
  const subdomain = cleaned.slice(0, cleaned.length - suffix.length);
  return subdomain || null;
}

export function getDomainWithoutWWW(url: string): string {
  if (!url || hasUserinfoAuthority(url)) return "(direct)";
  try {
    const hostname = new URL(url).hostname.replace(/^www\./, "");
    if (hostname) return hostname;
    return "(direct)";
  } catch {
    try {
      if (url.includes(".") && !url.includes(" ")) {
        return new URL(`https://${url}`).hostname.replace(/^www\./, "");
      }
    } catch {
      return "(direct)";
    }
    return "(direct)";
  }
}

export function isEmailMatched(email: string, entry: string): boolean {
  if (!email || typeof entry !== "string" || !entry) return false;
  const address = email.trim().toLowerCase();
  const normalizedEntry = entry.trim().toLowerCase();
  if (address === normalizedEntry) return true;
  return (
    normalizedEntry.startsWith("@") &&
    extractEmailDomain(address) === normalizedEntry
  );
}

export function extractEmailDomain(email: string): string | null {
  if (!email || typeof email !== "string") return null;
  const normalized = email.trim().toLowerCase();
  if (/\s/.test(normalized)) return null;
  const atCount = (normalized.match(/@/g) ?? []).length;
  if (atCount !== 1) return null;
  const atIndex = normalized.lastIndexOf("@");
  if (atIndex <= 0 || atIndex === normalized.length - 1) return null;
  const domain = normalized.slice(atIndex + 1);
  if (!HOSTNAME_REGEX.test(domain)) return null;
  return `@${domain}`;
}
