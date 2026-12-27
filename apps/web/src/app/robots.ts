import type { MetadataRoute } from "next";

import { PUBLIC_APP_URL } from "@hvelv/shared/lib/brand";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", disallow: "/" }],
    host: new URL(PUBLIC_APP_URL).host,
  };
}
