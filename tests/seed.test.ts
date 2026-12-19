import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { buildRamp } from "../seed/color.js";
import componentJson from "../seed/component.json";
import coreJson from "../seed/core.json";
import desktopJson from "../seed/grid/desktop.json";
import mobileJson from "../seed/grid/mobile.json";
import tabletJson from "../seed/grid/tablet.json";
import wideJson from "../seed/grid/wide.json";
import darkJson from "../seed/semantic/dark.json";
import lightJson from "../seed/semantic/light.json";
import { checkAliases, flattenTokens, type TokenMap } from "../src/generator/tokens";

const STEPS = ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"];
/** Each slot's chosen colour, and the step it sits at. */
const BRAND = {
  primary: ["#9D48C3", "500"],
  complementary: ["#E8C22E", "200"],
  muted: ["#846A92", "500"],
  flipped: ["#62B73C", "400"],
  zany: ["#C2E32A", "200"],
} as const;
const SLOTS = Object.keys(BRAND) as (keyof typeof BRAND)[];

const core = flattenTokens(coreJson);
const component = flattenTokens(componentJson);
const semantic = { light: flattenTokens(lightJson), dark: flattenTokens(darkJson) };
const grid = {
  mobile: flattenTokens(mobileJson),
  tablet: flattenTokens(tabletJson),
  desktop: flattenTokens(desktopJson),
  wide: flattenTokens(wideJson),
};

const merge = (...maps: TokenMap[]): TokenMap => new Map(maps.flatMap((map) => [...map]));
const valueOf = (path: string) => core.get(path)?.$value;
const rampOf = (slot: string) =>
  Object.fromEntries(STEPS.map((step) => [step, String(valueOf(`color.brand.${slot}.${step}`))]));

test.each(["light", "dark"] as const)("every alias resolves in %s", (mode) => {
  const pool = merge(core, semantic[mode], component);
  expect(checkAliases(pool, pool)).toEqual([]);
});

// No file holds grid.span.N: the generator computes it. A mode may only point
// at spans within its own column count.
test.each([
  ["mobile", 4],
  ["tablet", 8],
  ["desktop", 12],
  ["wide", 12],
] as const)("every alias resolves in grid/%s (%i columns)", (mode, columns) => {
  const spans = new Set(Array.from({ length: columns }, (_, i) => `grid.span.${i + 1}`));
  expect(grid[mode].get("grid.columns")?.$value).toBe(columns);
  expect(checkAliases(grid[mode], merge(core, grid[mode]), spans)).toEqual([]);
});

test("light and dark define the same tokens", () => {
  expect([...semantic.light.keys()].sort()).toEqual([...semantic.dark.keys()].sort());
});

// Case-sensitive: core's "Hero and marketing headlines" is prose, not the slot.
test.each([
  "core.json",
  "component.json",
  "semantic/light.json",
  "semantic/dark.json",
  "grid/mobile.json",
  "grid/tablet.json",
  "grid/desktop.json",
  "grid/wide.json",
])("no reference to hero remains in %s", (file) => {
  const raw = readFileSync(new URL(`../seed/${file}`, import.meta.url), "utf8");
  expect(raw.split("\n").filter((line) => line.includes("hero"))).toEqual([]);
});

test.each(["light", "dark"] as const)("semantic brand tokens are renamed in %s", (mode) => {
  expect([...semantic[mode].keys()]).toEqual(
    expect.arrayContaining([
      "brand.primary.surface",
      "brand.primary.fill",
      "brand.primary.fg",
      "fg.on-brand-primary",
    ]),
  );
});

test("brand slots are exactly the five in the spec", () => {
  expect(Object.keys(coreJson.color.brand)).toEqual(SLOTS);
});

test.each(SLOTS)("slot %s has every step, each a hex colour", (slot) => {
  const prefix = `color.brand.${slot}.`;
  const paths = [...core.keys()].filter((path) => path.startsWith(prefix));
  expect(paths).toEqual(STEPS.map((step) => prefix + step));
  for (const path of paths) expect(valueOf(path), path).toMatch(/^#[0-9A-F]{6}$/);
});

// For primary this means the default settings reproduce the seed exactly.
test.each(SLOTS)("slot %s is the ramp buildRamp makes from its chosen colour", (slot) => {
  const [hex, step] = BRAND[slot];
  expect(buildRamp(hex, rampOf("primary"))).toEqual({ ramp: rampOf(slot), anchor: step });
});

test("no TODO-TROY placeholders remain in the brand slots", () => {
  const marked = [...core].filter(([, token]) => token.$description === "TODO-TROY");
  expect(marked.map(([path]) => path)).toEqual([]);
});

test("font family defaults", () => {
  expect(["display", "body", "mono"].map((role) => valueOf(`font.family.${role}`))).toEqual([
    "Inter",
    "Inter",
    "JetBrains Mono",
  ]);
});
