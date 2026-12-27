import type { ReactNode } from "react";
import { Text } from "react-email";

import { emailTheme } from "../theme/email-theme";

const shadowTextStyle = {
  fontFamily: emailTheme.font.family,
  fontSize: emailTheme.font.size.sm,
  fontWeight: emailTheme.font.weight.regular,
  color: emailTheme.font.colors.tertiary,
  margin: "0 0 12px 0",
  lineHeight: emailTheme.font.lineHeight,
};

export function EmailShadowText({ children }: { children: ReactNode }) {
  return <Text style={shadowTextStyle}>{children}</Text>;
}
