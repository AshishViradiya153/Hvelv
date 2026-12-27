import { AppProviders } from "@/components/providers/AppProviders";

export default function CustomDomainViewLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main id="main-content" tabIndex={-1}>
      <AppProviders mode="viewer">{children}</AppProviders>
    </main>
  );
}
