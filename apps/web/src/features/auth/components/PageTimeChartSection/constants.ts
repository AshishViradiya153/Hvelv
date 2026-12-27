import { msg } from "@lingui/core/macro";

import type { PageTimePoint, PageTimeViewer } from "./types";

export const DEFAULT_POINTS: PageTimePoint[] = [
  { page: "1", seconds: 22 },
  { page: "2", seconds: 41 },
  { page: "3", seconds: 37 },
  { page: "4", seconds: 64 },
  { page: "5", seconds: 58 },
  { page: "6", seconds: 71 },
  { page: "7", seconds: 33 },
  { page: "8", seconds: 49 },
  { page: "9", seconds: 28 },
  { page: "10", seconds: 55 },
];

export const DEFAULT_VIEWER: PageTimeViewer = {
  name: msg`Ava Johnson`,
  email: "ava@acme.com",
  avatarUrl: `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56" viewBox="0 0 56 56">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#737373"/>
      <stop offset="1" stop-color="#262626"/>
    </linearGradient>
  </defs>
  <rect width="56" height="56" rx="28" fill="url(#g)"/>
  <text x="28" y="34" font-size="18" text-anchor="middle" font-family="ui-sans-serif,system-ui" fill="white" font-weight="700">AJ</text>
</svg>`,
  )}`,
};
