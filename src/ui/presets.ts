import { DEFAULT_SETTINGS, type GridMode } from "../generator";

export type Preset = {
  width: number;
  /** Device or screen names. Devices that share a width share an entry. */
  name?: string;
};

/**
 * Portrait widths for devices, checked 2026-12-19. Sources are in
 * docs/superpowers/plans/2026-12-19-plugin-4-fonts-presets.md.
 */
const PRESETS: Record<GridMode, Preset[]> = {
  Mobile: [
    { width: 402, name: "iPhone 17, iPhone 17 Pro" },
    { width: 420, name: "iPhone Air" },
    { width: 440, name: "iPhone 17 Pro Max" },
    { width: 360, name: "Samsung Galaxy S26" },
    { width: 412, name: "Google Pixel 10" },
  ],
  Tablet: [
    { width: 756, name: "iPad mini" },
    { width: 820, name: "iPad, iPad Air 11″" },
    { width: 1032, name: "iPad Pro 13″" },
  ],
  Desktop: [
    { width: 1280 },
    { width: 1366 },
    { width: 1512, name: "MacBook Pro 14″" },
    { width: 1728, name: "MacBook Pro 16″" },
  ],
  Wide: [
    { width: 1920, name: "Full HD" },
    { width: 2560, name: "QHD" },
    { width: 3440, name: "Ultrawide" },
  ],
};

/** The default comes first. Its width is the seed's, never typed in here. */
export function presetsFor(mode: GridMode): Preset[] {
  const width = DEFAULT_SETTINGS.viewports[mode];
  const isDefault = (preset: Preset) => preset.width === width;
  const presets = PRESETS[mode];
  return [presets.find(isDefault) ?? { width }, ...presets.filter((preset) => !isDefault(preset))];
}
