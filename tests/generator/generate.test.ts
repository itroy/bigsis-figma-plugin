import vm from "node:vm";
import { build } from "esbuild";
import { expect, test } from "vitest";
import {
  BASELINES,
  DEFAULT_SETTINGS,
  generate,
  GRID_MODES,
  type TokenSet,
} from "../../src/generator";
import { seed } from "../../src/generator/seed";
import { checkAliases, type TokenMap } from "../../src/generator/tokens";

const defaults = generate(DEFAULT_SETTINGS);

const without = (map: TokenMap, pattern: RegExp) =>
  new Map([...map].filter(([path]) => !pattern.test(path)));
const primaryRamp = (set: TokenSet) =>
  [...set.primitives]
    .filter(([path]) => path.startsWith("color.brand.primary."))
    .map(([, token]) => token.$value);

test("default settings reproduce the seed exactly", () => {
  expect(defaults.primitives).toEqual(without(seed.core, /^text\./));
  expect(defaults.semantic).toEqual(seed.semantic);
  expect(defaults.component).toEqual(seed.component);
  for (const mode of GRID_MODES) {
    expect(without(defaults.grid[mode], /^grid\.span\.\d+$/)).toEqual(seed.grid[mode]);
  }
  expect(defaults.textStyles).toHaveLength(18);
});

test("a new brand colour changes all five ramps, and nothing else", () => {
  const set = generate({ ...DEFAULT_SETTINGS, brandColour: "#2563eb" });
  expect(set.primitives.get("color.brand.primary.500")?.$value).toBe("#2563EB");
  expect(set.brandColours).toEqual({
    primary: "#2563EB",
    complementary: "#E77929",
    muted: "#59709D",
    flipped: "#DA9C14",
    zany: "#CBF31D",
  });
  const changed = [...set.primitives]
    .filter(([path, token]) => token.$value !== defaults.primitives.get(path)?.$value)
    .map(([path]) => path);
  expect(changed.every((path) => path.startsWith("color.brand."))).toBe(true);
  for (const colour of Object.values(set.brandColours)) {
    expect([...set.primitives.values()].map(({ $value }) => $value)).toContain(colour);
  }
});

test("a colour set by hand stays when the brand colour changes", () => {
  const slotColours = { muted: "#123456" };
  const { brandColours } = generate({ ...DEFAULT_SETTINGS, brandColour: "#2563EB", slotColours });
  expect(brandColours).toMatchObject({ complementary: "#E77929", muted: "#123456" });
});

test.each(["complementary", "muted", "flipped", "zany"] as const)("a new %s colour changes only its own ramp", (slot) => {
  const slotColours = { ...DEFAULT_SETTINGS.slotColours, [slot]: "#4a63f0" };
  const set = generate({ ...DEFAULT_SETTINGS, slotColours });
  const changed = [...set.primitives].filter(
    ([path, token]) => token.$value !== defaults.primitives.get(path)?.$value,
  );
  expect(changed).toHaveLength(11);
  expect(changed.every(([path]) => path.startsWith(`color.brand.${slot}.`))).toBe(true);
  expect(set.primitives.get(`color.brand.${slot}.500`)?.$value).toBe("#4A63F0");
});

test.each(["#FFFFFF", "#000000", "#808080"])("brand colour %s gives 11 valid colours", (hex) => {
  const colours = primaryRamp(generate({ ...DEFAULT_SETTINGS, brandColour: hex }));
  expect(colours).toHaveLength(11);
  for (const colour of colours) expect(colour).toMatch(/^#[0-9A-F]{6}$/);
});

const SLOTS = ["primary", "complementary", "muted", "flipped", "zany"];

test.each(["Light", "Dark"] as const)("every brand colour has the same semantic colours in %s", (mode) => {
  const semantic = defaults.semantic[mode];
  for (const slot of SLOTS) {
    for (const part of ["surface", "fill", "fg"]) {
      const primary = String(semantic.get(`brand.primary.${part}`)?.$value);
      expect(semantic.get(`brand.${slot}.${part}`)?.$value).toBe(primary.replace("primary", slot));
      expect(defaults.scopes.get(`brand.${slot}.${part}`)).not.toEqual([]);
    }
    expect(semantic.get(`fg.on-brand-${slot}`)?.$value).toBe("{color.neutral.900}");
  }
});

/** WCAG contrast between two colour tokens, through their aliases. */
function contrast(mode: "Light" | "Dark", a: string, b: string): number {
  const luminance = (path: string): number => {
    const value = String((defaults.semantic[mode].get(path) ?? defaults.primitives.get(path))!.$value);
    if (value.startsWith("{")) return luminance(value.slice(1, -1));
    const [r, g, blue] = [1, 3, 5].map((i) => {
      const c = parseInt(value.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * blue;
  };
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

test.each(["Light", "Dark"] as const)("text on every default brand colour passes AA in %s", (mode) => {
  for (const slot of SLOTS) {
    expect(contrast(mode, `brand.${slot}.fg`, `brand.${slot}.surface`), slot).toBeGreaterThanOrEqual(4.5);
    expect(contrast(mode, `fg.on-brand-${slot}`, `brand.${slot}.fill`), slot).toBeGreaterThanOrEqual(4.5);
  }
});

test("font settings feed the three family tokens", () => {
  const fonts = { display: "Roboto", body: "Arial", mono: "Courier" };
  const { primitives } = generate({ ...DEFAULT_SETTINGS, fonts });
  const families = ["display", "body", "mono"].map((role) => primitives.get(`font.family.${role}`));
  expect(families.map((token) => token?.$value)).toEqual(["Roboto", "Arial", "Courier"]);
});

test.each(BASELINES)("every alias resolves at baseline %i", (baseline) => {
  const set = generate({ ...DEFAULT_SETTINGS, baseline });
  for (const mode of ["Light", "Dark"] as const) {
    const pool = new Map([...set.primitives, ...set.semantic[mode], ...set.component]);
    expect(checkAliases(pool, pool)).toEqual([]);
  }
  for (const mode of GRID_MODES) {
    const pool = new Map([...set.primitives, ...set.grid[mode]]);
    expect(checkAliases(set.grid[mode], pool)).toEqual([]);
  }
});

// Every expected number here is worked out by hand from spec sections 4 and 6.
test("the baseline and all four viewports reach the output", () => {
  const viewports = { Mobile: 393, Tablet: 800, Desktop: 1280, Wide: 2560 };
  const set = generate({ ...DEFAULT_SETTINGS, baseline: 18, viewports });
  expect(set.primitives.get("space.6")?.$value).toBe(18);
  expect(set.primitives.get("font.size.md")?.$value).toBe(12);

  const expected = {
    Mobile: { column: 83, margin: 12.5 },
    Tablet: { column: 78, margin: 25 },
    Desktop: { column: 78, margin: 73 },
    Wide: { column: 184, margin: 77 },
  };
  for (const mode of GRID_MODES) {
    expect(set.layouts[mode], mode).toMatchObject({ viewport: viewports[mode], ...expected[mode] });
    expect(set.grid[mode].get("grid.viewport")?.$value, mode).toBe(viewports[mode]);
    expect(set.grid[mode].get("grid.margin")?.$value, mode).toBe(expected[mode].margin);
    expect(set.grid[mode].get("grid.span.1")?.$value, mode).toBe(expected[mode].column);
  }
});

test.each([
  ["Mobile", [83, 182, 281, 380, 380, 380, 380, 380, 380, 380, 380, 380]],
  ["Desktop", [82, 188, 294, 400, 506, 612, 718, 824, 930, 1036, 1142, 1248]],
] as const)("%s span tokens hold the width of 1 to 12 columns", (mode, widths) => {
  expect(widths.map((_, i) => defaults.grid[mode].get(`grid.span.${i + 1}`)?.$value)).toEqual(widths);
});

test("a viewport reaches its own mode only", () => {
  const viewports = { ...DEFAULT_SETTINGS.viewports, Mobile: 393 };
  const set = generate({ ...DEFAULT_SETTINGS, viewports });
  expect(set.grid.Mobile.get("grid.viewport")?.$value).toBe(393);
  expect(set.layouts.Mobile.margin).toBe(16.5);
  expect(set.grid.Tablet).toEqual(defaults.grid.Tablet);
});

test("fallbacks list thirds, sixths and twelfths on Mobile and Tablet", () => {
  expect(defaults.fallbacks.map(({ mode, fraction }) => `${mode} ${fraction}`)).toEqual([
    "Mobile third",
    "Mobile sixth",
    "Mobile twelfth",
    "Tablet third",
    "Tablet sixth",
    "Tablet twelfth",
  ]);
});

test("every variable has scopes; shadows, durations and easings have none", () => {
  const { primitives, semantic, component, grid, scopes } = defaults;
  for (const map of [primitives, semantic.Light, component, grid.Mobile]) {
    for (const [path, token] of map) {
      expect(scopes.has(path), path).toBe(!["boxShadow", "other"].includes(token.$type));
    }
  }
});

test("only primitive colours are hidden from Figma's pickers", () => {
  const { primitives, scopes } = defaults;
  const hidden = [...scopes].filter(([, list]) => list.length === 0).map(([path]) => path);
  const colours = [...primitives].filter(([, token]) => token.$type === "color").map(([path]) => path);
  expect(hidden).toEqual(colours);
});

test("changed settings leave no trace in later results", () => {
  const before = structuredClone(defaults);
  generate({
    brandColour: "#00AA00",
    slotColours: { complementary: "#111111", muted: "#222222", flipped: "#333333", zany: "#444444" },
    baseline: 48,
    fonts: { display: "A", body: "B", mono: "C" },
    viewports: { Mobile: 360, Tablet: 800, Desktop: 1280, Wide: 2560 },
  });
  expect(generate(DEFAULT_SETTINGS)).toEqual(before);
});

test("bad settings are named", () => {
  expect(() => generate({ ...DEFAULT_SETTINGS, brandColour: "#FFF" })).toThrow(
    expect.objectContaining({ setting: "brandColour" }),
  );
});

test("the bundled generator runs with no Node or Figma globals", async () => {
  const bundle = await build({
    stdin: {
      contents: `
        import { generate, DEFAULT_SETTINGS } from "./src/generator";
        globalThis.count = generate(DEFAULT_SETTINGS).primitives.size;
      `,
      resolveDir: process.cwd(),
    },
    bundle: true,
    format: "iife",
    target: "es2017",
    write: false,
  });
  const context: { count?: number } = vm.createContext({});
  vm.runInContext(bundle.outputFiles[0]!.text, context);
  expect(context.count).toBe(defaults.primitives.size);
});
