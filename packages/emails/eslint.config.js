import { config } from "@hvelv/eslint-config/react-internal";

export default [
  ...config,
  {
    // Transactional HTML email: clients strip <style>/classes, inline is required.
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "shadcn/no-inline-styles": "off",
      "shadcn/no-raw-colors": "off",
      "shadcn/no-arbitrary-values": "off",
    },
  },
];
