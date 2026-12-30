import { GRID_MODES, seed, type GridMode } from "./seed";

export const BASELINES = [12, 18, 24, 30, 36, 48] as const;
export type Baseline = (typeof BASELINES)[number];

/** The brand slots besides `primary`. */
export const OTHER_SLOTS = ["complementary", "muted", "flipped", "zany"] as const;
export type OtherSlot = (typeof OTHER_SLOTS)[number];
export const BRAND_SLOTS = ["primary", ...OTHER_SLOTS] as const;
export type BrandSlot = (typeof BRAND_SLOTS)[number];

export type Settings = {
  /** The `primary` slot, as #RRGGBB. */
  readonly brandColour: string;
  /** Other brand slots set by hand, as #RRGGBB. A missing one is calculated from `brandColour`. */
  readonly slotColours: Readonly<Partial<Record<OtherSlot, string>>>;
  readonly baseline: Baseline;
  readonly fonts: { readonly display: string; readonly body: string; readonly mono: string };
  readonly viewports: Readonly<Record<GridMode, number>>;
};

const family = (role: string) => String(seed.core.get(`font.family.${role}`)!.$value);
const viewport = (mode: GridMode) => Number(seed.grid[mode].get("grid.viewport")!.$value);

/** Read from the seed, so a default is never typed in twice. */
export const DEFAULT_SETTINGS: Settings = {
  brandColour: String(seed.core.get("color.brand.primary.500")!.$value),
  slotColours: {},
  baseline: 24,
  fonts: { display: family("display"), body: family("body"), mono: family("mono") },
  viewports: {
    Mobile: viewport("Mobile"),
    Tablet: viewport("Tablet"),
    Desktop: viewport("Desktop"),
    Wide: viewport("Wide"),
  },
};

/** The slots' defaults before they were calculated, so files saved then can be told apart. */
export const EARLIER_SLOT_DEFAULTS: Readonly<Record<OtherSlot, string>> = {
  complementary: "#E8C22E",
  muted: "#846A92",
  flipped: "#62B73C",
  zany: "#C2E32A",
};

/** `setting` is the path to the bad setting. The message is for developers, not the panel. */
export class SettingError extends Error {
  readonly setting: string;
  /** The smallest value that would work, when there is one. */
  readonly minimum?: number;

  constructor(setting: string, problem: string, minimum?: number) {
    super(`${setting}: ${problem}`);
    this.name = "SettingError";
    this.setting = setting;
    if (minimum !== undefined) this.minimum = minimum;
  }
}

function checkColour(setting: string, colour: string | undefined): void {
  if (!/^#[0-9a-f]{6}$/i.test(String(colour))) {
    throw new SettingError(setting, `"${colour}" is not a #RRGGBB colour`);
  }
}

/** Also copes with missing parts, since saved settings aren't type-checked. */
export function validateSettings(settings: Settings): void {
  const { brandColour, baseline } = settings;
  const slotColours: Partial<Settings["slotColours"]> = settings.slotColours ?? {};
  const fonts: Partial<Settings["fonts"]> = settings.fonts ?? {};
  const viewports: Partial<Settings["viewports"]> = settings.viewports ?? {};
  checkColour("brandColour", brandColour);
  for (const slot of OTHER_SLOTS) {
    if (slotColours[slot] !== undefined) checkColour(`slotColours.${slot}`, slotColours[slot]);
  }
  if (!BASELINES.includes(baseline)) {
    throw new SettingError("baseline", `${baseline} is not one of ${BASELINES.join(", ")}`);
  }
  for (const role of ["display", "body", "mono"] as const) {
    const name = fonts[role];
    if (typeof name !== "string" || !name.trim()) {
      throw new SettingError(`fonts.${role}`, "no font family given");
    }
  }
  for (const mode of GRID_MODES) {
    const width = viewports[mode];
    if (!Number.isInteger(width) || Number(width) <= 0) {
      throw new SettingError(`viewports.${mode}`, `${width} is not a whole number above 0`);
    }
  }
}
