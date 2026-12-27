import type { ReactNode } from "react";
import { Link as ReactEmailLink } from "react-email";

import { emailBaseTextStyle, emailTheme } from "../theme/email-theme";

export function EmailLink({
  href,
  children,
  color,
  ariaLabel,
}: {
  href: string;
  children: ReactNode;
  color?: string | undefined;
  ariaLabel?: string | undefined;
}) {
  return (
    <ReactEmailLink
      href={href}
      aria-label={ariaLabel}
      style={{
        ...emailBaseTextStyle,
        textDecoration: "underline",
        color: color ?? emailTheme.font.colors.tertiary,
      }}
    >
      {children}
    </ReactEmailLink>
  );
}
