import type { ReactNode } from "react";

import {
  Globe,
  Laptop,
  Monitor,
  Smartphone,
  Tablet,
} from "@hvelv/ui/components/icons";

import {
  BROWSER_CATALOG,
  DEVICE_CATALOG,
  matchesAlias,
  OS_CATALOG,
} from "@/features/analytics/shared/deviceBreakdownCatalog";

function BrowserLogo({
  name,
  className,
}: {
  name: "chrome" | "safari" | "firefox" | "edge" | "opera";
  className?: string | undefined;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- decorative brand mark
    <img
      src={`/icons/browsers/${name}.svg`}
      alt=""
      aria-hidden
      draggable={false}
      className={className}
    />
  );
}

export function getBrowserIcon(browser: string, className?: string): ReactNode {
  const value = browser.toLowerCase();
  if (matchesAlias(value, BROWSER_CATALOG.edge.aliases))
    return <BrowserLogo name="edge" className={className} />;
  if (matchesAlias(value, BROWSER_CATALOG.opera.aliases))
    return <BrowserLogo name="opera" className={className} />;
  if (matchesAlias(value, BROWSER_CATALOG.firefox.aliases)) {
    return <BrowserLogo name="firefox" className={className} />;
  }
  if (matchesAlias(value, BROWSER_CATALOG.safari.aliases)) {
    return <BrowserLogo name="safari" className={className} />;
  }
  if (matchesAlias(value, BROWSER_CATALOG.chrome.aliases)) {
    return <BrowserLogo name="chrome" className={className} />;
  }
  return <Globe className={className} />;
}

function MacOSIcon({ className }: { className?: string | undefined }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden
    >
      <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
    </svg>
  );
}

function WindowsIcon({ className }: { className?: string | undefined }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden
    >
      <path d="M3 12V6.75l6-1.32v6.48L3 12zm17-9v8.75l-10 .15V5.21L20 3zM3 13l6 .09v6.81l-6-1.15V13zm17 .25V22L10 20.9v-6.75l10 .1z" />
    </svg>
  );
}

function LinuxIcon({ className }: { className?: string | undefined }) {
  return (
    <svg
      className={className}
      viewBox="0 0 256 256"
      fill="currentColor"
      aria-hidden
    >
      <path d="M229 214.25a8 8 0 0 1-11.24-1.25C216.39 211.27 184 169.86 184 88a56 56 0 0 0-112 0c0 81.86-32.37 123.27-33.75 125a8 8 0 0 1-12.51-10c.15-.2 7.69-9.9 15.13-28.74C47.77 156.8 56 127.64 56 88a72 72 0 0 1 144 0c0 39.64 8.23 68.8 15.13 86.28c7.48 18.94 15.06 28.64 15.14 28.74a8 8 0 0 1-1.27 11.23M100 88a12 12 0 1 0 12 12a12 12 0 0 0-12-12m68 12a12 12 0 1 0-12 12a12 12 0 0 0 12-12m-68.42 28.84a8 8 0 0 0-7.15 14.31l32 16a7.94 7.94 0 0 0 7.15 0l32-16a8 8 0 0 0-7.16-14.31L128 143.05ZM128 176a54.07 54.07 0 0 0-47 28.11a8 8 0 1 0 14 7.78a37.35 37.35 0 0 1 66 0a8 8 0 0 0 14-7.78A54.07 54.07 0 0 0 128 176" />
    </svg>
  );
}

function AndroidIcon({ className }: { className?: string | undefined }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden
    >
      <path d="M17.52 15.34a1 1 0 1 1 0-2 1 1 0 0 1 0 2m-11.04 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2m11.4-6.02 2-3.46a.4.4 0 0 0-.15-.57.4.4 0 0 0-.57.16l-2.02 3.5a12.5 12.5 0 0 0-10.27-.01l-2.03-3.5a.4.4 0 0 0-.56-.16.4.4 0 0 0-.16.57l2 3.46c-3.43 1.88-5.27 3-5.27 4.51v4.78c0 1.51 1.84 2.64 4.27 2.64H18.9c2.43 0 4.27-1.13 4.27-2.64v-4.78c0-1.51-1.84-2.64-4.27-2.64z" />
    </svg>
  );
}

function AppleMobileIcon({ className }: { className?: string | undefined }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden
    >
      <path d="M17.05 20.28c-.98.95-2.05.88-3.08.4-1.09-.5-2.08-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
    </svg>
  );
}

export function getOSIcon(os: string, className?: string): ReactNode {
  const value = os.toLowerCase();
  if (matchesAlias(value, OS_CATALOG.macos.aliases)) {
    return <MacOSIcon className={className} />;
  }
  if (matchesAlias(value, OS_CATALOG.windows.aliases) || value === "win") {
    return <WindowsIcon className={className} />;
  }
  if (matchesAlias(value, OS_CATALOG.linux.aliases)) {
    return <LinuxIcon className={className} />;
  }
  if (matchesAlias(value, OS_CATALOG.android.aliases))
    return <AndroidIcon className={className} />;
  if (matchesAlias(value, OS_CATALOG.ios.aliases)) {
    return <AppleMobileIcon className={className} />;
  }
  if (matchesAlias(value, BROWSER_CATALOG.chrome.aliases)) {
    return <BrowserLogo name="chrome" className={className} />;
  }
  return <Monitor className={className} />;
}

export function getDeviceIcon(device: string, className?: string): ReactNode {
  const value = device.toLowerCase();
  if (matchesAlias(value, DEVICE_CATALOG.laptop.aliases)) {
    return <Laptop className={className} />;
  }
  if (matchesAlias(value, DEVICE_CATALOG.mobile.aliases)) {
    return <Smartphone className={className} />;
  }
  if (matchesAlias(value, DEVICE_CATALOG.tablet.aliases)) {
    return <Tablet className={className} />;
  }
  return <Monitor className={className} />;
}
