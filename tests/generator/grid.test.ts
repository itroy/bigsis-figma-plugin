import { expect, test } from "vitest";
import { generateGrid, layoutGrid, spanWidth } from "../../src/generator/grid";
import { scaleCore } from "../../src/generator/scale";
import { GRID_MODES, seed } from "../../src/generator/seed";
import { BASELINES, DEFAULT_SETTINGS } from "../../src/generator/settings";

const { viewports } = DEFAULT_SETTINGS;
const mobile = (viewport: number) =>
  layoutGrid("Mobile", { viewport, columns: 4, margin: 16, gutter: 16 });

// The spec's worked examples.
test.each([
  [412, 83, 380, 16],
  [440, 90, 408, 16],
  [393, 78, 360, 16.5],
])("Mobile at %i", (viewport, column, used, margin) => {
  expect(mobile(viewport)).toEqual({ viewport, columns: 4, gutter: 16, column, used, margin });
});

// [column, margin] for Mobile, Tablet, Desktop, Wide
test.each([
  [24, [[83, 16], [67, 32], [82, 96], [122, 96]]],
  [18, [[88, 12], [74, 25], [91, 75], [131, 75]]],
  [48, [[63, 32], [38, 64], [44, 192], [84, 192]]],
] as const)("column and margin for the default viewports at baseline %i", (baseline, expected) => {
  const core = scaleCore(seed.core, baseline);
  const layouts = GRID_MODES.map((mode) => generateGrid(mode, viewports[mode], core).layout);
  expect(layouts.map(({ column, margin }) => [column, margin])).toEqual(expected);
});

test.each(BASELINES)("layouts fill the viewport and spans are whole at baseline %i", (baseline) => {
  const core = scaleCore(seed.core, baseline);
  for (const mode of GRID_MODES) {
    for (let viewport = 1000; viewport < 1100; viewport++) {
      const { layout } = generateGrid(mode, viewport, core);
      expect(layout.used + 2 * layout.margin).toBe(viewport);
      expect(Number.isInteger(spanWidth(layout, 5))).toBe(true);
    }
  }
});

test("spans count gutters and clamp to the column count", () => {
  expect([1, 2, 4, 12].map((n) => spanWidth(mobile(412), n))).toEqual([83, 182, 380, 380]);
});

test("the margin keeps its alias unless pixels are left over", () => {
  const margin = (viewport: number) =>
    generateGrid("Mobile", viewport, seed.core).tokens.get("grid.margin")?.$value;
  expect([margin(412), margin(393)]).toEqual(["{space.4}", 16.5]);
});

test("a fraction falls back exactly when it doesn't divide the columns", () => {
  const parts = { half: 2, third: 3, quarter: 4, sixth: 6, twelfth: 12 };
  for (const mode of GRID_MODES) {
    const { fallbacks, layout } = generateGrid(mode, viewports[mode], seed.core);
    const expected = Object.entries(parts)
      .filter(([, n]) => layout.columns % n !== 0)
      .map(([fraction]) => ({ mode, fraction, columns: layout.columns }));
    expect(fallbacks).toEqual(expected);
  }
});

test("the narrowest workable viewport has 1px columns; one less names the setting", () => {
  const core = scaleCore(seed.core, 48);
  expect(generateGrid("Desktop", 924, core).layout.column).toBe(1);
  expect(() => generateGrid("Desktop", 923, core)).toThrow(
    expect.objectContaining({
      setting: "viewports.Desktop",
      message: expect.stringContaining("924"),
    }),
  );
});
