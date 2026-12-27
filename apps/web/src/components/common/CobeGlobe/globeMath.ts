export { clamp } from "@hvelv/shared/lib/math";

export type RGB = readonly [number, number, number];
export type LatLng = readonly [number, number];

export type MutableRGB = [number, number, number];
export type MutableLatLng = [number, number];

export function toMutableRGB(rgb: RGB): MutableRGB {
  return [rgb[0], rgb[1], rgb[2]];
}

export function toMutableLatLng(ll: LatLng): MutableLatLng {
  return [ll[0], ll[1]];
}

export function sameLatLng(a: LatLng, b: LatLng, eps = 0.05): boolean {
  return Math.abs(a[0] - b[0]) < eps && Math.abs(a[1] - b[1]) < eps;
}

function wrapAngle(a: number): number {
  const twoPi = Math.PI * 2;
  let x = (a + Math.PI) % twoPi;
  if (x < 0) x += twoPi;
  return x - Math.PI;
}

export function angleDelta(from: number, to: number): number {
  return wrapAngle(to - from);
}
