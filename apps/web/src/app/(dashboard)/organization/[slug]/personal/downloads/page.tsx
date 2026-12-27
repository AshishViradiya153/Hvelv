import { makeOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

import { OrgDocumentsRoutePage } from "../../OrgDocumentsRoutePage";

export const generateMetadata = makeOrgRouteMetadata("/personal/downloads");

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  return (
    <OrgDocumentsRoutePage
      slug={slug}
      searchParams={sp}
      activeFilter="organization"
      space="personal"
      personal
    />
  );
}
