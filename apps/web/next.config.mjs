import process from "node:process";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  agentRules: false,
  allowedDevOrigins: ["127.0.0.1"],

  serverExternalPackages: ["@aws-sdk/client-s3", "pg", "mupdf", "sharp"],

  transpilePackages: [
    "@extend-ai/react-xlsx",
    "@glideapps/glide-data-grid",
    "@hvelv/emails",
    "dxf-viewer",
  ],

  experimental: {
    instrumentationClientRouterTransitionEvents: true,
    webVitalsAttribution: ["CLS", "LCP", "INP"],
    turbopackMemoryEviction: "auto",
    turbopackFileSystemCacheForDev: true,
    turbopackGc: {
      minProgressMs: 500,
      rootTtlMs: 45_000,
    },
    optimizePackageImports: [
      "date-fns",
      "date-fns-tz",
      "radix-ui",
      "recharts",
      "@glideapps/glide-data-grid",
      "@extend-ai/react-xlsx",
      "react-pdf",
      "@uppy/core",
      "@uppy/react",
      "@tus/server",
    ],
    swcPlugins: [
      [
        "@lingui/swc-plugin",
        {
          jsxPlaceholderAttribute: "_t",
          jsxPlaceholderDefaults: {
            a: "link",
            strong: "bold",
          },
        },
      ],
    ],
    serverActions: {
      bodySizeLimit: "5mb",
    },
  },

  turbopack: {
    resolveAlias: {
      clsx: "./src/lib/clsx-cn-shim.ts",
    },
    resolveExtensions: [".ts", ".tsx", ".js", ".jsx", ".json"],
  },

  typescript: {
    ignoreBuildErrors: false,
  },

  images: {
    localPatterns: [
      {
        pathname: "/api/image",
      },
      {
        pathname: "/brand-64x64.png",
      },
    ],
    remotePatterns: [
      ...(process.env.NODE_ENV === "production"
        ? []
        : [{ hostname: "localhost" }]),
      // OAuth avatars and locale flags only; never plain http.
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
      {
        protocol: "https",
        hostname: "flag.vercel.app",
        pathname: "/l/**",
      },
      // R2 platform images; NEXT_PUBLIC_* var is inlined at build time.
      ...(process.env["NEXT_PUBLIC_R2_IMAGE_PUBLIC_BASE_URL"]
        ? [
            /** @type {{ protocol: "https", hostname: string }} */ ({
              protocol: "https",
              hostname: new URL(
                process.env["NEXT_PUBLIC_R2_IMAGE_PUBLIC_BASE_URL"],
              )["hostname"],
            }),
          ]
        : []),
    ],
    minimumCacheTTL: 86400, // 1 day: remote URLs are mutable
    formats: ["image/avif", "image/webp"],
  },

  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "X-DNS-Prefetch-Control",
            value: "on",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Permissions-Policy",
            value:
              "camera=(), microphone=(), geolocation=(), publickey-credentials-get=(self), publickey-credentials-create=(self)",
          },
          ...(process.env.NODE_ENV === "production"
            ? [
                {
                  key: "Strict-Transport-Security",
                  value: "max-age=31536000; includeSubDomains; preload",
                },
              ]
            : []),
        ],
      },
      {
        source: "/pdfjs/pdf.worker.min.mjs",
        headers: [
          {
            key: "Content-Type",
            value: "application/javascript",
          },
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/pdfjs/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/api/image",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
          {
            key: "CDN-Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
          {
            key: "Vercel-CDN-Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
        ],
      },
    ];
  },

  logging: {
    fetches: {
      fullUrl: false,
      hmrRefreshes: true,
    },
    incomingRequests: {
      ignore: [
        /\/api\/health/,
        /\/_next\/static/,
        /\/favicon\.ico/,
        /\/pdf\.worker\.min\.mjs/,
      ],
    },
  },
};

export default nextConfig;
