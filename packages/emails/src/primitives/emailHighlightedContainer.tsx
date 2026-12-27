import type { ReactNode } from "react";
import { Section } from "react-email";

import { emailTheme } from "../theme/email-theme";

export function EmailHighlightedContainer({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <Section
      style={{
        backgroundColor: emailTheme.background.colors.highlight,
        borderRadius: emailTheme.border.radius.md,
        padding: "20px",
        marginBottom: "24px",
        border: `1px solid ${emailTheme.border.color.highlighted}`,
      }}
    >
      {children}
    </Section>
  );
}
