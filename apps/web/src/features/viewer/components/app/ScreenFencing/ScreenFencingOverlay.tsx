"use client";

import * as React from "react";
import { Trans } from "@lingui/react/macro";

import { ShieldCheck } from "@hvelv/ui/components/icons";

import { DEFAULT_FENCING_SETTINGS } from "./settings";
import { useScreenFencingBand } from "./useScreenFencingBand";

interface ScreenFencingOverlayProps {
  surfaceRef: React.RefObject<HTMLElement | null>;
}

const SCREEN_FENCING_COVER_IMAGE =
  "repeating-linear-gradient(45deg, rgba(255,255,255,0.028) 0px, rgba(255,255,255,0.028) 2px, transparent 2px, transparent 12px)";

/** Alpha 1 is a security invariant: a translucent cover is an affine transform
 *  of the page, so one Autocontrast drag reverses it. Not a config knob. */
function screenFencingCoverStyle(mask: string): React.CSSProperties {
  return {
    backgroundColor: "rgb(7 10 15)",
    backgroundImage: SCREEN_FENCING_COVER_IMAGE,
    maskImage: mask,
    WebkitMaskImage: mask,
  };
}

export function ScreenFencingOverlay({
  surfaceRef,
}: ScreenFencingOverlayProps) {
  const { overlayRef } = useScreenFencingBand(surfaceRef, true);

  const fhOut = `${DEFAULT_FENCING_SETTINGS.band}px`;
  const fhIn = `${DEFAULT_FENCING_SETTINGS.band * 0.55}px`;

  const bandMask = [
    "linear-gradient(to bottom,",
    "black 0px,",
    `black calc(var(--fy, 40%) - var(--fh-out, ${fhOut})),`,
    `transparent calc(var(--fy, 40%) - var(--fh-in, ${fhIn})),`,
    `transparent calc(var(--fy, 40%) + var(--fh-in, ${fhIn})),`,
    `black calc(var(--fy, 40%) + var(--fh-out, ${fhOut})),`,
    "black 100%)",
  ].join(" ");

  return (
    <div className="pointer-events-none absolute inset-0 z-40">
      <div
        ref={overlayRef}
        data-screen-fencing="cover"
        aria-hidden="true"
        className="absolute inset-0"
        style={screenFencingCoverStyle(bandMask)}
      />

      {/* Tell screen readers the page is redacted, not blank. */}
      <p className="sr-only" role="note">
        <Trans>
          Screen Fencing is on for this document. Most of the page is covered
          and only a full-width band around your pointer stays readable. Move
          the pointer, or use the up and down arrow keys to move the band.
        </Trans>
      </p>

      {/* Quiet mode badge, not an alert. */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-3 flex justify-center"
      >
        <div className="flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1 text-[11px] font-medium text-white/70 ring-1 ring-white/15 backdrop-blur-md">
          <ShieldCheck className="size-3.5" />
          <Trans>Screen Fencing</Trans>
        </div>
      </div>

      {/* Printing drops the mask, so the cover becomes total, not transparent. */}
      <style
        dangerouslySetInnerHTML={{
          __html: `@media print { [data-screen-fencing="cover"] { mask-image: none !important; -webkit-mask-image: none !important; } }`,
        }}
      />
    </div>
  );
}
