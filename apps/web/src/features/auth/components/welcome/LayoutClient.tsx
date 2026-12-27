"use client";

import * as React from "react";
import { Suspense } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";

import { useMediaQuery } from "@hvelv/ui/hooks/useMediaQuery";

import { regionGlobeFocus } from "@/lib/utils/regionMapping";

const CobeGlobe = dynamic(
  () =>
    import("@/components/common/CobeGlobe").then((m) => ({
      default: m.CobeGlobe,
    })),
  { ssr: false },
);

export type LayoutW = "md" | "lg" | "xl" | "full";

type WelcomeCtx = Readonly<{
  selectedRegion: string | null;
  setSelectedRegion: (region: string | null) => void;
  layoutW: LayoutW;
  setLayoutW: (w: LayoutW) => void;
}>;

const WelcomeLayoutContext = React.createContext<WelcomeCtx | null>(null);

// Media query (technical value, not UI copy).
const DESKTOP_MEDIA_QUERY = "(min-width: 768px)";

export function useWelcomeLayout() {
  const ctx = React.useContext(WelcomeLayoutContext);
  if (!ctx) {
    throw new Error("useWelcomeLayout must be used within LayoutClient");
  }
  return ctx;
}

function Shell({
  children,
  showGlobe,
  layoutW,
  region,
}: {
  children: React.ReactNode;
  showGlobe: boolean;
  layoutW: LayoutW;
  region: string | null;
}) {
  const desktop = useMediaQuery(DESKTOP_MEDIA_QUERY);

  const maxWClassName = showGlobe
    ? "max-w-md"
    : layoutW === "full"
      ? "max-w-none w-full"
      : layoutW === "xl"
        ? "max-w-6xl"
        : layoutW === "lg"
          ? "max-w-4xl"
          : "max-w-md";

  const focus = React.useMemo(() => regionGlobeFocus(region), [region]);

  return (
    <>
      <div
        className={[
          "relative z-1 mx-auto w-full md:min-h-screen",
          layoutW === "full" || layoutW === "xl"
            ? "md:max-w-none md:px-2 lg:px-4"
            : "md:max-w-6xl md:px-8 lg:px-12",
        ].join(" ")}
      >
        <div
          className={[
            "md:grid md:min-h-screen md:items-stretch",
            showGlobe ? "md:grid-cols-2" : "md:grid-cols-1",
          ].join(" ")}
        >
          {showGlobe && desktop && (
            <div className="relative hidden md:block">
              <div className="relative flex h-full w-full items-center justify-end">
                <CobeGlobe
                  className="aspect-square w-[min(38vw,520px)] max-w-[520px]"
                  focusLocation={focus?.location ?? null}
                  focusLabel={focus?.label}
                  focusMarkerId={focus ? `storage-${region}` : undefined}
                />
              </div>
            </div>
          )}

          <div
            className={[
              "relative flex min-h-screen items-center justify-center py-10 md:min-h-0 md:py-12",
              layoutW === "full" || layoutW === "xl" ? "px-2 sm:px-3" : "px-6",
              showGlobe ? "md:justify-start md:px-10" : "md:justify-center",
              (layoutW === "full" || layoutW === "xl") && showGlobe
                ? "md:px-4"
                : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <div className={["relative w-full", maxWClassName].join(" ")}>
              {children}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

/** Pathname-aware chrome inside Suspense (Cache Components). */
function RouteShell({
  children,
  region,
  layoutW,
}: {
  children: React.ReactNode;
  region: string | null;
  layoutW: LayoutW;
}) {
  const pathname = usePathname();
  const showGlobe = pathname === "/welcome";

  return (
    <Shell showGlobe={showGlobe} layoutW={layoutW} region={region}>
      {children}
    </Shell>
  );
}

/** Welcome chrome; layoutW lives outside Suspense. */
export function LayoutClient({ children }: { children: React.ReactNode }) {
  const [region, setRegion] = React.useState<string | null>(null);
  const [layoutW, setLayoutW] = React.useState<LayoutW>("md");

  const value = React.useMemo(
    () => ({
      selectedRegion: region,
      setSelectedRegion: setRegion,
      layoutW,
      setLayoutW,
    }),
    [region, layoutW],
  );

  return (
    <WelcomeLayoutContext.Provider value={value}>
      <Suspense
        fallback={
          <Shell showGlobe={false} layoutW={layoutW} region={region}>
            {children}
          </Shell>
        }
      >
        <RouteShell region={region} layoutW={layoutW}>
          {children}
        </RouteShell>
      </Suspense>
    </WelcomeLayoutContext.Provider>
  );
}
