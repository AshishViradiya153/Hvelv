"use client";

import {
  PageLayout,
  ScaffoldContainer,
  type PageLayoutProps,
} from "@/components/layouts";

type AccountPageLayoutProps = Omit<
  PageLayoutProps,
  "size" | "scaffoldSectionClassName" | "scaffoldContainerClassName"
>;

export function AccountPageLayout({
  children,
  ...props
}: AccountPageLayoutProps) {
  return (
    <PageLayout
      {...props}
      size="small"
      scaffoldSectionClassName="w-full pt-2 pb-6"
    >
      <ScaffoldContainer size="small">{children}</ScaffoldContainer>
    </PageLayout>
  );
}
