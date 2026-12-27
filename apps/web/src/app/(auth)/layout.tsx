import { Logo } from "@hvelv/ui/components/logo";

import { PublicLocaleSwitcher } from "@/components/common/PublicLocaleSwitcher";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="relative isolate min-h-screen w-full select-none">
      <PublicLocaleSwitcher anchored />
      <Logo absolute />
      <main id="main-content" tabIndex={-1} className="relative z-1">
        {children}
      </main>
    </div>
  );
}
