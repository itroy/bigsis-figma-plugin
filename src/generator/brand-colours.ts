import { buildRamp, fromLch, hexToRgb, rgbToHex, srgbToLinear, toLch } from "../../seed/color.js";
import { seed } from "./seed";
import { OTHER_SLOTS, type OtherSlot } from "./settings";
import { findAliases } from "./tokens";

// The recipes for colours calculated from the brand colour. See the design in
// docs/superpowers/specs/2026-12-20-calculated-brand-colours-design.md.

/** How much more vivid than the brand colour, and the most each may be. */
const VIVID = 1.55;
const MOST_VIVID = { complementary: 0.8, zany: 0.9 };
const MUTED_CHROMA = 0.35;
/** Either side of the opposite hue. */
const ZANY_TURNS = [150, 210] as const;
/** WCAG AA for normal text. */
const AA = 4.5;
const LIGHTEN_STEP = 0.005;

/** Where screen hues sit on the painter's wheel, which puts green opposite red. */
const PAINTERS_WHEEL: readonly (readonly [screen: number, painter: number])[] = [
  [0, 0],
  [30, 60],
  [60, 120],
  [120, 180],
  [240, 240],
  [300, 300],
  [360, 360],
];

const wrap = (degrees: number) => ((degrees % 360) + 360) % 360;

function convertHue(hue: number, from: 0 | 1, to: 0 | 1): number {
  const end = PAINTERS_WHEEL.findIndex((point, i) => i > 0 && hue <= point[from]);
  const [a, b] = [PAINTERS_WHEEL[end - 1]!, PAINTERS_WHEEL[end]!];
  return a[to] + ((hue - a[from]) / (b[from] - a[from])) * (b[to] - a[to]);
}
const oppositeHue = (hue: number) => convertHue(wrap(convertHue(hue, 0, 1) + 180), 1, 0);

function toHsl(hex: string): { h: number; s: number; l: number } {
  const [r, g, b] = hexToRgb(hex);
  const max = Math.max(r, g, b);
  const range = max - Math.min(r, g, b);
  const l = max - range / 2;
  if (range === 0) return { h: 0, s: 0, l };
  const sixth =
    max === r ? ((g - b) / range + 6) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return { h: sixth * 60, s: range / (1 - Math.abs(2 * l - 1)), l };
}

function fromHsl(h: number, s: number, l: number): string {
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return rgbToHex([channel(0), channel(8), channel(4)]);
}

/** Degrees between two hues, as the eye sees them. */
function hueGap(a: string, b: string): number {
  const gap = (Math.abs(toLch(a).h - toLch(b).h) * 180) / Math.PI;
  return Math.min(gap, 360 - gap);
}

const PRIMARY = "color.brand.primary.";
/** Every slot's ramp is built on this one's lightness, as the seeded ramps were. */
const reference = Object.fromEntries(
  [...seed.core]
    .filter(([path]) => path.startsWith(PRIMARY))
    .map(([path, token]) => [path.slice(PRIMARY.length), String(token.$value)]),
);
export const rampFor = (colour: string): Record<string, string> => buildRamp(colour, reference).ramp;

/** The text and background of each pairing a slot is used in, as the seed has them for primary. */
const PAIRS = (["Light", "Dark"] as const).flatMap((mode) =>
  [
    ["brand.primary.fg", "brand.primary.surface"],
    ["fg.on-brand-primary", "brand.primary.fill"],
  ].map((pair) => pair.map((path) => findAliases(seed.semantic[mode].get(path)!.$value)[0]!)),
);

function contrast(a: string, b: string): number {
  const [dark, light] = [a, b]
    .map((hex) => {
      const [r, g, blue] = hexToRgb(hex).map(srgbToLinear) as [number, number, number];
      return 0.2126 * r + 0.7152 * g + 0.0722 * blue;
    })
    .sort((x, y) => x - y) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

function isReadable(colour: string): boolean {
  const ramp = rampFor(colour);
  const hex = (path: string) =>
    path.startsWith(PRIMARY) ? ramp[path.slice(PRIMARY.length)]! : String(seed.core.get(path)!.$value);
  return PAIRS.every(([text, background]) => contrast(hex(text!), hex(background!)) >= AA);
}

/** Lightens a colour, if it has to, until text on all its surfaces and fills is readable. */
function makeReadable(colour: string): string {
  const { L, C, h } = toLch(colour);
  let readable = colour;
  for (let n = 1; !isReadable(readable) && L + n * LIGHTEN_STEP <= 1; n++) {
    readable = fromLch(L + n * LIGHTEN_STEP, C, h);
  }
  return readable;
}

/** The other four brand colours, worked out from the brand colour. */
export function calculateSlots(brandColour: string): Record<OtherSlot, string> {
  const { h, s, l } = toHsl(brandColour);
  const { L, C, h: hue } = toLch(brandColour);
  const vivid = (degrees: number, most: number) => fromHsl(degrees, Math.min(most, s * VIVID), l);

  const complementary = vivid(oppositeHue(h), MOST_VIVID.complementary);
  const flipped = rgbToHex(hexToRgb(brandColour).map((channel) => 1 - channel));
  const [near, far] = ZANY_TURNS.map((turn) => vivid(wrap(h + turn), MOST_VIVID.zany)) as [string, string];
  const standsOut = (colour: string) =>
    Math.min(hueGap(colour, complementary), hueGap(colour, flipped));

  const slots: Record<OtherSlot, string> = {
    complementary,
    muted: fromLch(L, C * MUTED_CHROMA, hue),
    flipped,
    zany: standsOut(near) >= standsOut(far) ? near : far,
  };
  for (const slot of OTHER_SLOTS) slots[slot] = makeReadable(slots[slot]);
  return slots;
}
