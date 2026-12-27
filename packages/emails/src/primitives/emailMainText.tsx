import type { ReactNode } from "react";
import { Text } from "react-email";

import { emailTheme } from "../theme/email-theme";

const mainTextStyle = {
  fontFamily: emailTheme.font.family,
  fontSize: emailTheme.font.size.md,
  fontWeight: emailTheme.font.weight.regular,
  color: emailTheme.font.colors.primary,
  lineHeight: emailTheme.font.lineHeight,
  margin: "0 0 16px 0",
};

export function EmailMainText({ children }: { children: ReactNode }) {
  return <Text style={mainTextStyle}>{children}</Text>;
}
