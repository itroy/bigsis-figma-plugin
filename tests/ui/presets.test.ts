import { expect, test } from "vitest";
import { BASELINES, DEFAULT_SETTINGS, generate, GRID_MODES } from "../../src/generator";
import { presetsFor } from "../../src/ui/presets";

test.each(GRID_MODES)("%s starts with the default, and each width appears once", (mode) => {
  const widths = presetsFor(mode).map(({ width }) => width);
  expect(widths[0]).toBe(DEFAULT_SETTINGS.viewports[mode]);
  expect(new Set(widths).size).toBe(widths.length);
});

test.each(GRID_MODES)("every %s preset works at every baseline unit", (mode) => {
  for (const { width } of presetsFor(mode)) {
    for (const baseline of BASELINES) {
      const viewports = { ...DEFAULT_SETTINGS.viewports, [mode]: width };
      expect(() => generate({ ...DEFAULT_SETTINGS, baseline, viewports })).not.toThrow();
    }
  }
});

test("devices that share a width share an entry", () => {
  expect(presetsFor("Mobile")).toContainEqual({ width: 402, name: "iPhone 17, iPhone 17 Pro" });
});
