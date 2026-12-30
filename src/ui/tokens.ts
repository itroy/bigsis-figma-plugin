import type { BrandSlot, TokenSet } from "../generator";

/** One slot's colours, lightest first. */
export function brandRamp({ primitives }: TokenSet, slot: BrandSlot): { step: string; hex: string }[] {
  const prefix = `color.brand.${slot}.`;
  return [...primitives]
    .filter(([path]) => path.startsWith(prefix))
    .map(([path, token]) => ({ step: path.slice(prefix.length), hex: String(token.$value) }));
}

const SPACE = "space.";
/** The same at every baseline, so they say nothing about it. */
const FIXED = ["space.0", "space.px"];

/** The spacing variables that scale with the baseline unit, smallest first, by their names in Figma. */
export function spacingSteps({ primitives }: TokenSet): { name: string; px: number }[] {
  return [...primitives]
    .filter(([path]) => path.startsWith(SPACE) && !FIXED.includes(path))
    .map(([path, token]) => ({ name: path.replace(".", "/"), px: Number(token.$value) }))
    .sort((a, b) => a.px - b.px);
}
