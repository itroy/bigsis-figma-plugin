import { expect, test } from "vitest";
import { scaleCore } from "../../src/generator/scale";
import { seed } from "../../src/generator/seed";
import { BASELINES, type Baseline } from "../../src/generator/settings";
import { flattenTokens, type TokenMap } from "../../src/generator/tokens";

const at = (baseline: Baseline) => scaleCore(seed.core, baseline);
const value = (map: TokenMap, path: string) => map.get(path)?.$value;

test("baseline 24 changes nothing", () => {
  expect(at(24)).toEqual(seed.core);
});

test.each(BASELINES)("space.N is N micro units at baseline %i", (baseline) => {
  for (const [path, token] of at(baseline)) {
    const n = /^space\.(\d+)$/.exec(path)?.[1];
    if (n) expect(token.$value, path).toBe((Number(n) * baseline) / 6);
  }
});

// Sizes in order: 2xs xs sm md lg xl 2xl 3xl 4xl 5xl 6xl, then 7xl to 12xl
test.each([
  [12, [6, 6, 7, 8, 9, 10, 12, 15, 18, 24, 30, 38, 47, 59, 73, 92, 115]],
  [18, [8, 9, 11, 12, 14, 15, 18, 23, 27, 36, 45, 56, 71, 88, 110, 137, 172]],
  [30, [14, 15, 18, 20, 23, 25, 30, 38, 45, 60, 75, 94, 118, 146, 183, 229, 286]],
  [36, [17, 18, 21, 24, 27, 30, 36, 45, 54, 72, 90, 113, 141, 176, 219, 275, 344]],
  [48, [22, 24, 28, 32, 36, 40, 48, 60, 72, 96, 120, 150, 188, 234, 292, 366, 458]],
] as const)("font sizes at baseline %i round to whole pixels", (baseline, sizes) => {
  const sizeTokens = [...at(baseline)].filter(([path]) => path.startsWith("font.size."));
  expect(sizeTokens.map(([, token]) => token.$value)).toEqual(sizes);
});

test.each(BASELINES)(
  "line heights, space-after, icons and controls are whole at baseline %i",
  (baseline) => {
    for (const [path, token] of at(baseline)) {
      if (!/^(font\.(lineHeight|spaceAfter)|size\.(icon|control))\./.test(path)) continue;
      expect(token.$value, path).toBe((Number(value(seed.core, path)) * baseline) / 24);
      expect(Number.isInteger(token.$value), path).toBe(true);
    }
  },
);

test("7xl to 12xl each grow by 1.25 from 6xl, with line heights of whole baseline units", () => {
  const lineHeights: number[] = [];
  for (let step = 7; step <= 12; step++) {
    const size = Math.round(60 * 1.25 ** (step - 6));
    const lineHeight = Math.ceil((size * 1.15) / 24) * 24;
    expect(value(seed.core, `font.size.${step}xl`), `${step}xl`).toBe(size);
    expect(value(seed.core, `font.lineHeight.${step}xl`), `${step}xl`).toBe(lineHeight);
    lineHeights.push(lineHeight);
  }
  expect(lineHeights).toEqual([96, 120, 144, 168, 216, 264]);
});

test.each(BASELINES)("display line heights are whole baseline units at baseline %i", (baseline) => {
  const tokens = at(baseline);
  const units = [7, 8, 9, 10, 11, 12].map(
    (step) => Number(value(tokens, `font.lineHeight.${step}xl`)) / baseline,
  );
  expect(units).toEqual([4, 5, 6, 7, 9, 11]);
});

test.each(BASELINES)("line height plus space-after is whole baseline units at %i", (baseline) => {
  const tokens = at(baseline);
  const steps = [...tokens.keys()].filter((path) => path.startsWith("font.size.")).map((path) => path.slice(10));
  expect(steps).toHaveLength(17);
  for (const step of steps) {
    const total = Number(value(tokens, `font.lineHeight.${step}`)) + Number(value(tokens, `font.spaceAfter.${step}`));
    expect(total % baseline, step).toBe(0);
  }
});

test("rhythm fractions and space.half keep exact decimals", () => {
  const scaled = at(18);
  const fractions = ["half", "third", "quarter", "eighth"];
  expect(fractions.map((name) => value(scaled, `rhythm.${name}`))).toEqual([9, 6, 4.5, 2.25]);
  expect(value(scaled, "space.half")).toBe(1.5);
});

test("everything else stays fixed", () => {
  const fixed =
    /^(color|radius|borderWidth|opacity|duration|easing|breakpoint|text)\.|^font\.(family|weight|letterSpacing)\.|^size\.(container|panel)\.|^space\.px$/;
  const scaled = at(48);
  for (const [path, token] of seed.core) {
    if (fixed.test(path)) expect(scaled.get(path), path).toEqual(token);
  }
});

test("a token in an unknown group is named", () => {
  const odd = flattenTokens({ mystery: { a: { $value: 1, $type: "spacing" } } });
  expect(() => scaleCore(odd, 24)).toThrow("mystery.a");
});
