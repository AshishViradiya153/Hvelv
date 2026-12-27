type RGB = readonly [number, number, number];
type LatLng = readonly [number, number];

export type CobeMarker = Readonly<{
  id?: string | undefined;
  label?: string | undefined;
  location: LatLng;
  size: number;
  color?: RGB | undefined;
}>;

export type CobeArc = Readonly<{
  id?: string | undefined;
  from: LatLng;
  to: LatLng;
  color?: RGB | undefined;
}>;

export const DATA_CENTER_MARKERS: readonly CobeMarker[] = [
  {
    id: "iad",
    label: "USA",
    location: [38.9072, -77.0369],
    size: 0.045,
  },
  { id: "gru", label: "São Paulo", location: [-23.5505, -46.6333], size: 0.04 },
  { id: "lon", label: "London", location: [51.5072, -0.1276], size: 0.045 },
  { id: "fra", label: "Frankfurt", location: [50.1109, 8.6821], size: 0.045 },
  { id: "dub", label: "Dubai", location: [25.2048, 55.2708], size: 0.04 },
  { id: "bom", label: "Mumbai", location: [19.076, 72.8777], size: 0.045 },
  {
    id: "sin",
    label: "Singapore",
    location: [1.3521, 103.8198],
    size: 0.045,
  },
  { id: "hnd", label: "Tokyo", location: [35.6762, 139.6503], size: 0.045 },
  { id: "syd", label: "Sydney", location: [-33.8688, 151.2093], size: 0.045 },
] as const;

export const DATA_CENTER_ARCS: readonly CobeArc[] = [
  { id: "iad-lon", from: [38.9072, -77.0369], to: [51.5072, -0.1276] },
  { id: "lon-fra", from: [51.5072, -0.1276], to: [50.1109, 8.6821] },
  { id: "fra-dub", from: [50.1109, 8.6821], to: [25.2048, 55.2708] },
  { id: "dub-bom", from: [25.2048, 55.2708], to: [19.076, 72.8777] },
  { id: "bom-sin", from: [19.076, 72.8777], to: [1.3521, 103.8198] },
  { id: "sin-hnd", from: [1.3521, 103.8198], to: [35.6762, 139.6503] },
  { id: "hnd-syd", from: [35.6762, 139.6503], to: [-33.8688, 151.2093] },
  { id: "iad-gru", from: [38.9072, -77.0369], to: [-23.5505, -46.6333] },
] as const;
