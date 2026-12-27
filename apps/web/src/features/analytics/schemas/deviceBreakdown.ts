import { z } from "zod";

export interface BreakdownSlice {
  key: string;
  label: string;
  count: number;
  pct: number;
}

export interface DeviceBreakdown {
  total: number;
  devices: BreakdownSlice[];
  operatingSystems: BreakdownSlice[];
  browsers: BreakdownSlice[];
}

const breakdownSliceSchema = z.object({
  key: z.string(),
  label: z.string(),
  count: z.number(),
  pct: z.number(),
});

export const deviceBreakdownSchema = z.object({
  total: z.number(),
  devices: z.array(breakdownSliceSchema),
  operatingSystems: z.array(breakdownSliceSchema),
  browsers: z.array(breakdownSliceSchema),
});

export const EMPTY_BREAKDOWN: DeviceBreakdown = {
  total: 0,
  devices: [],
  operatingSystems: [],
  browsers: [],
};
