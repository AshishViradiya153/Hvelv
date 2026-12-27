import { BrandKitsPageClient } from "@/features/organization";

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <BrandKitsPageClient organizationSlug={slug} />;
}
