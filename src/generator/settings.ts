import { GRID_MODES, seed, type GridMode } from "./seed";

export const BASELINES = [12, 18, 24, 30, 36, 48] as const;
export type Baseline = (typeof BASELINES)[number];

export type Settings = {
  /** The `primary` slot, as #RRGGBB. */
  brandColour: string;
  baseline: Baseline;
  fonts: { display: string; body: string; mono: string };
  viewports: Record<GridMode, number>;
};

const family = (role: string) => String(seed.core.get(`font.family.${role}`)!.$value);
const viewport = (mode: GridMode) => Number(seed.grid[mode].get("grid.viewport")!.$value);

/** Read from the seed, so a default is never typed in twice. */
export const DEFAULT_SETTINGS: Settings = {
  brandColour: String(seed.core.get("color.brand.primary.500")!.$value),
  baseline: 24,
  fonts: { display: family("display"), body: family("body"), mono: family("mono") },
  viewports: {
    Mobile: viewport("Mobile"),
    Tablet: viewport("Tablet"),
    Desktop: viewport("Desktop"),
    Wide: viewport("Wide"),
  },
};

/** `setting` is the path to the bad setting. The message is for developers, not the panel. */
export class SettingError extends Error {
  readonly setting: string;

  constructor(setting: string, problem: string) {
    super(`${setting}: ${problem}`);
    this.name = "SettingError";
    this.setting = setting;
  }
}

export function validateSettings(settings: Settings): void {
  const { brandColour, baseline, fonts, viewports } = settings;
  if (!/^#[0-9a-f]{6}$/i.test(brandColour)) {
    throw new SettingError("brandColour", `"${brandColour}" is not a #RRGGBB colour`);
  }
  if (!BASELINES.includes(baseline)) {
    throw new SettingError("baseline", `${baseline} is not one of ${BASELINES.join(", ")}`);
  }
  for (const role of ["display", "body", "mono"] as const) {
    if (!fonts[role].trim()) throw new SettingError(`fonts.${role}`, "no font family given");
  }
  for (const mode of GRID_MODES) {
    const width = viewports[mode];
    if (!Number.isInteger(width) || width <= 0) {
      throw new SettingError(`viewports.${mode}`, `${width} is not a whole number above 0`);
    }
  }
}
