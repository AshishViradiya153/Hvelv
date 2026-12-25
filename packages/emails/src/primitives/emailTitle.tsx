import type { ReactNode } from "react";
import { Heading } from "react-email";

import { emailTheme } from "../theme/email-theme";

const titleStyle = {
  fontFamily: emailTheme.font.family,
  fontSize: emailTheme.font.size.xl,
  fontWeight: emailTheme.font.weight.bold,
  color: emailTheme.font.colors.highlighted,
  margin: "0 0 12px 0",
  lineHeight: 1.3,
};

export function EmailTitle({ children }: { children: ReactNode }) {
  return (
    <Heading style={titleStyle} as="h1">
      {children}
    </Heading>
  );
}
