import { Font, Head } from "react-email";

import { emailTheme } from "../theme/email-theme";

export function EmailHead() {
  return (
    <Head>
      <Font
        fontFamily={emailTheme.font.family}
        fallbackFontFamily="sans-serif"
        fontStyle="normal"
        fontWeight={emailTheme.font.weight.regular}
      />
    </Head>
  );
}
