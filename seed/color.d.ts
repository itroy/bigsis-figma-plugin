export function buildRamp(
  seedHex: string,
  referenceRamp: Record<string, string>,
): { ramp: Record<string, string>; anchor: string };
/** Red, green and blue, each 0 to 1. */
export function hexToRgb(hex: string): [number, number, number];
export function rgbToHex(rgb: readonly number[]): string;
export function srgbToLinear(channel: number): number;
/** OKLCH. The hue is in radians. */
export function toLch(hex: string): { L: number; C: number; h: number };
/** Reduces chroma until the colour fits in sRGB. */
export function fromLch(L: number, C: number, h: number): string;
