import type { CobeMarker } from "./CobeGlobe.data";

interface CobeGlobeMarkerLabelProps {
  marker: CobeMarker;
  isSelected: boolean;
}

export function CobeGlobeMarkerLabel({
  marker,
  isSelected,
}: CobeGlobeMarkerLabelProps) {
  return (
    <div
      data-cobe-id={marker.id}
      className={[
        "pointer-events-none absolute z-10 rounded-md px-2 py-1 text-xs font-medium shadow-sm backdrop-blur-sm transition-[opacity,filter,transform] duration-300",
        isSelected
          ? "bg-primary text-primary-foreground ring-primary/25 ring-1"
          : "bg-black/70 text-white",
      ].join(" ")}
      style={{
        positionAnchor: `--cobe-${marker.id}`,
        bottom: "anchor(top)",
        left: "anchor(center)",
        translate: "-50% 0",
        marginBottom: 10,
        opacity: `var(--cobe-visible-${marker.id}, 0)`,
        filter: `blur(calc((1 - var(--cobe-visible-${marker.id}, 0)) * 8px))`,
        transform: `scale(calc(0.98 + var(--cobe-visible-${marker.id}, 0) * 0.02))`,
      }}
    >
      {isSelected && (
        <div className="bg-primary absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 rounded-sm" />
      )}
      {marker.label}
    </div>
  );
}
