// Every rounding rule in the plugin. Anything not here is never rounded;
// grid margins may be half pixels.

/** Font sizes go to the nearest whole pixel, halves up. */
export const roundFontSize = (px: number): number => Math.round(px);

/** Columns lose their fraction; the leftover pixels go into the margins. */
export const floorColumn = (px: number): number => Math.floor(px);
