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
  expect(defaults.textStyles).toHaveLength(12);
});

test("a new brand colour changes only the primary ramp", () => {
  const set = generate({ ...DEFAULT_SETTINGS, brandColour: "#4a63f0" });
  expect(set.primitives.get("color.brand.primary.500")?.$value).toBe("#4A63F0");
  const changed = [...set.primitives]
    .filter(([path, token]) => token.$value !== defaults.primitives.get(path)?.$value)
    .map(([path]) => path);
  expect(changed.filter((path) => !path.startsWith("color.brand.primary."))).toEqual([]);
});

test.each(["#FFFFFF", "#000000", "#808080"])("brand colour %s gives 11 valid colours", (hex) => {
  const colours = primaryRamp(generate({ ...DEFAULT_SETTINGS, brandColour: hex }));
  expect(colours).toHaveLength(11);
  for (const colour of colours) expect(colour).toMatch(/^#[0-9A-F]{6}$/);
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

test("changed settings leave no trace in later results", () => {
  const before = structuredClone(defaults);
  generate({
    brandColour: "#00AA00",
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
