import { loadRoomForRequest } from "@/features/organization/server/seeds";
import { seedOrgLayout } from "@/features/organization/server/seeds/seedOrgLayout";
import { organizationDisplayName } from "@/features/organization/shared/identity/organizationIdentity";

import "server-only";

import type { Metadata } from "next";
import { setupI18n, type Messages } from "@lingui/core";

import { SOURCE_LOCALE } from "@hvelv/shared/lib/i18n/appLocales";
import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { buildRouteMetadata } from "@/lib/utils/misc/routeMetadata";

import { messages as enMessages } from "../../../locales/generated/en.mjs";

type RouteParams = Record<string, string | string[] | undefined>;

export function generateRouteMetadata(
  pathname: string,
  params: RouteParams = {},
  options?: { orgName?: string | undefined; roomName?: string | undefined },
): Metadata {
  const i18n = setupI18n({
    locale: SOURCE_LOCALE,
    messages: { [SOURCE_LOCALE]: enMessages as Messages },
  });
  return buildRouteMetadata(msgTr(i18n), pathname, params, options);
}

function paramString(value: string | string[] | undefined): string | undefined {
  if (typeof value === "string") return value;
  return value?.[0];
}

export async function generateOrgRouteMetadata(
  pathname: string,
  params: RouteParams & { slug?: string | string[] | undefined },
  options?: { roomName?: string | undefined },
): Promise<Metadata> {
  const slug = paramString(params.slug);
  const seed = slug ? await seedOrgLayout(slug) : null;
  return generateRouteMetadata(pathname, params, {
    orgName: organizationDisplayName(seed?.organization) || undefined,
    roomName: options?.roomName,
  });
}

export function makeOrgRouteMetadata(suffix: string = "") {
  return async function generateMetadata({
    params,
  }: {
    params: Promise<{ slug: string }>;
  }): Promise<Metadata> {
    const { slug } = await params;
    return generateOrgRouteMetadata(`/organization/${slug}${suffix}`, { slug });
  };
}

export async function routeMetadata(
  pathname: string,
  params: RouteParams & {
    slug?: string | string[] | undefined;
    id?: string | string[] | undefined;
  },
): Promise<Metadata> {
  const slug = paramString(params.slug);
  const id = paramString(params.id);
  if (!slug || !id) {
    return generateOrgRouteMetadata(pathname, params);
  }
  const loaded = await loadRoomForRequest({ slug, id });
  return generateOrgRouteMetadata(pathname, params, {
    roomName: loaded.room?.name.trim() || undefined,
  });
}
