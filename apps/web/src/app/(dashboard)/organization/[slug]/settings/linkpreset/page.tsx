import { LinkPresetsPageClient } from "@/features/links";

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <LinkPresetsPageClient organizationSlug={slug} />;
}
