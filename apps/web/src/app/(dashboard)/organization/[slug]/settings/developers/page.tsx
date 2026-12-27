/* @license Enterprise */

import { redirect } from "next/navigation";

import { devWhUrl } from "@/lib/utils/routes/settingsRoutes";

export default async function DevelopersIndexPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  redirect(devWhUrl(slug));
}
