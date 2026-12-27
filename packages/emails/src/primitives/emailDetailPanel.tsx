import type { ReactNode } from "react";

import { EmailHighlightedContainer } from "./emailHighlightedContainer";

export function EmailDetailPanel({ children }: { children: ReactNode }) {
  return <EmailHighlightedContainer>{children}</EmailHighlightedContainer>;
}
