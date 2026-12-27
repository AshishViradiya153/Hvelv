import "server-only";

import { getAppUrl } from "@/lib/env/envAccessors";

function orgAppBase(): string {
  return getAppUrl();
}

function orgPath(org: { id: string; slug: string | null }): string {
  return org.slug ? `/organization/${org.slug}` : `/organization/${org.id}`;
}

export function orgUrl(org: { id: string; slug: string | null }): string {
  return `${orgAppBase()}${orgPath(org)}`;
}

export function orgBillingUrl(org: {
  id: string;
  slug: string | null;
}): string {
  return `${orgAppBase()}${orgPath(org)}/settings/billing`;
}
