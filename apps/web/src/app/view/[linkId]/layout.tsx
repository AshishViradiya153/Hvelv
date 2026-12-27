import { AppProviders } from "@/components/providers/AppProviders";

export default function ViewLinkLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AppProviders mode="viewer">{children}</AppProviders>;
}
