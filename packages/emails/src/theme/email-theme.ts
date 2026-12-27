import { PRODUCT_META } from "@hvelv/shared/lib/brand";

const grayScale = {
  gray100: "#000000",
  gray90: "#141414",
  gray60: "#333333",
  gray50: "#666666",
  gray35: "#b3b3b3",
  gray20: "#ebebeb",
  gray15: "#f1f1f1",
  gray10: "#fcfcfc",
  gray0: "#ffffff",
} as const;

const colors = {
  accent: "#1269cf",
} as const;

export const emailTheme = {
  font: {
    colors: {
      highlighted: grayScale.gray60,
      primary: grayScale.gray50,
      tertiary: grayScale.gray35,
      inverted: grayScale.gray0,
      accent: colors.accent,
    },
    family: "Trebuchet MS",
    monoFamily:
      'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
    weight: {
      regular: 400,
      bold: 600,
    },
    size: {
      sm: "12px",
      md: "13px",
      lg: "16px",
      xl: "24px",
    },
    lineHeight: "20px",
  },
  border: {
    radius: { sm: "4px", md: "8px" },
    color: { highlighted: grayScale.gray20 },
  },
  background: {
    page: grayScale.gray10,
    colors: { highlight: grayScale.gray15 },
    button: grayScale.gray60,
    transparent: {
      medium: "rgba(0, 0, 0, 0.08)",
      light: "rgba(0, 0, 0, 0.04)",
    },
  },
  layout: {
    contentWidth: 333,
  },
  button: {
    padding: "14px 24px",
    fontSize: "16px",
    width: "100%",
  },
} as const;

export const emailBaseTextStyle = {
  fontFamily: emailTheme.font.family,
  lineHeight: emailTheme.font.lineHeight,
} as const;

export const AUTH_EMAIL = {
  bg: emailTheme.background.page,
  text: emailTheme.font.colors.highlighted,
  muted: emailTheme.font.colors.primary,
  faint: emailTheme.font.colors.tertiary,
  border: emailTheme.border.color.highlighted,
  link: emailTheme.font.colors.accent,
  buttonBg: emailTheme.background.button,
  buttonText: emailTheme.font.colors.inverted,
  fontFamily: emailTheme.font.family,
  maxWidth: `${emailTheme.layout.contentWidth}px`,
} as const;

const emailAssetBaseUrl = (process.env["NEXT_PUBLIC_APP_URL"] ||
  PRODUCT_META.url)["replace"](/\/$/, "");

export const EMAIL_LOGO_URL = `${emailAssetBaseUrl}/brand-64x64.png`;
