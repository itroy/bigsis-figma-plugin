# Plugin Step 1: Generator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A pure `generate(settings)` that returns the full Big Sis token set and reproduces the seed exactly at default settings.

**Architecture:** `src/generator/` holds small pure modules (settings, scaling, rounding, grid, text styles, scopes) and one `generate` that assembles them. Seed JSON is imported, so it gets bundled; nothing reads files or touches Figma. Tokens keep the seed's DTCG form, with aliases left as `{path}` strings for step 2 to turn into Figma aliases.

**Tech Stack:** TypeScript 7, Vitest, esbuild. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-19-bigsis-figma-plugin-design.md`

## Approved by Troy

The spec doesn't settle these. Troy approved each recommendation on 2026-12-19.

1. **Do icon and control sizes scale with the baseline?** `size.*` is in neither the "scales" nor the "fixed" list. Recommendation: `size.icon.*` and `size.control.*` scale; `size.container.*` and `size.panel.*` stay fixed. If controls stayed fixed, body text at baseline 48 would have a 48px line height inside a 40px input. All icon and control sizes are multiples of 4, so they stay whole at every option. Task 2 adds this to the spec.
2. **`space.px` and `space.half`.** Recommendation: `space.px` stays 1 (it's a hairline); `space.half` scales as half a micro unit and keeps exact decimals (1.5 at baseline 18), like the rhythm fractions.
3. **Grid margin: alias or number.** The seed margin is an alias such as `{space.4}`, but the spec adds leftover pixels to it. Recommendation: keep the alias when nothing is left over (true for all four default viewports), and write the number when there is (16.5 at 393 wide). That's the only way to match the seed exactly and follow the margin rule.

## Global Constraints

- The generator is a pure function: settings in, token set out. No file access, no Figma API.
- Token values live only in the seed files and the generator.
- At default settings the output matches the seed values exactly.
- Baseline options: 12, 18, 24, 30, 36, 48.
- Rounding is declared, in one module: font sizes to the nearest whole pixel, halves up; columns floored; margins may be half pixels; nothing else is rounded.
- Which columns a span covers is never rounded. A fraction that doesn't fit falls back to full width, and the fallback is reported.
- Errors name the setting or the token.
- Token format is DTCG (`$value` / `$type`).
- Error text here is for developers. Panel copy is Troy's, in step 3, keyed off the error's `setting` field.
- No new dependency. Never commit to main.

## Review Focus

1. A malformed brand colour (`#FFF`, `9D48C3`, empty): rejected, naming the setting. `buildRamp` itself would return `#NANNANNAN` colours without complaint. (Task 1)
2. A viewport too narrow for its margins and gutters, which happens sooner at large baselines (desktop needs 924 at baseline 48): an error naming that viewport, never a zero or negative column. (Task 3)
3. Black, white or grey as the brand colour: a full ramp of valid hex values. (Task 5)
4. Generating with changed settings, then with defaults: the second result still matches the seed, so nothing leaks into the seed data. (Task 5)
5. A new seed token in a group the generator doesn't know: an error naming the token, never a silently unscaled or unscoped variable. (Tasks 2 and 4)

## File Structure

| File (in `src/generator/`) | Responsibility |
|---|---|
| `tokens.ts` | Token types, flatten, alias checks (moved from `tests/support/`) |
| `seed.ts` | The seed JSON, flattened once |
| `settings.ts` | `Settings`, `DEFAULT_SETTINGS`, `BASELINES`, validation, `SettingError` |
| `rounding.ts` | Every rounding rule |
| `scale.ts` | Which core tokens scale with the baseline |
| `grid.ts` | Column, margin and span maths; fraction fallbacks |
| `text-styles.ts` | Text style names and definitions |
| `scopes.ts` | Which Figma pickers each variable appears in |
| `index.ts` | `generate(settings)` |

Tests mirror these in `tests/generator/`.

---

### Task 1: Tokens, seed and settings

**Files:**
- Move: `tests/support/tokens.ts` → `src/generator/tokens.ts`; `tests/support/tokens.test.ts` → `tests/generator/tokens.test.ts`
- Create: `src/generator/seed.ts`, `src/generator/settings.ts`
- Modify: `tests/seed.test.ts` (import path only)
- Test: `tests/generator/settings.test.ts`

**Interfaces:**
- Produces:

```ts
// tokens.ts: unchanged exports Token, TokenMap, flattenTokens, findAliases, checkAliases

// seed.ts
export const GRID_MODES = ["Mobile", "Tablet", "Desktop", "Wide"] as const;
export type GridMode = (typeof GRID_MODES)[number];
export const seed: {
  core: TokenMap;
  semantic: Record<"Light" | "Dark", TokenMap>;
  component: TokenMap;
  grid: Record<GridMode, TokenMap>;
};

// settings.ts
export const BASELINES = [12, 18, 24, 30, 36, 48] as const;
export type Baseline = (typeof BASELINES)[number];
export type Settings = {
  brandColour: string;
  baseline: Baseline;
  fonts: { display: string; body: string; mono: string };
  viewports: Record<GridMode, number>;
};
export const DEFAULT_SETTINGS: Settings;
export class SettingError extends Error { readonly setting: string } // constructor(setting, problem); message `${setting}: ${problem}`
export function validateSettings(settings: Settings): void; // throws SettingError for the first problem
```

- [ ] **Step 1: Commit the plan, then move the token helpers**

```bash
git add docs && git commit -m "docs: add step 1 generator plan"
mkdir -p src/generator tests/generator
git mv tests/support/tokens.ts src/generator/tokens.ts
git mv tests/support/tokens.test.ts tests/generator/tokens.test.ts
```

Fix the two imports. Run: `pnpm typecheck && pnpm test`
Expected: the same 45 tests pass.

- [ ] **Step 2: Write the failing tests** in `tests/generator/settings.test.ts`

```ts
const withSetting = (change: object) => ({ ...DEFAULT_SETTINGS, ...change }) as Settings;

test("defaults match the spec's panel settings table", () => {
  expect(DEFAULT_SETTINGS).toEqual({
    brandColour: "#9D48C3",
    baseline: 24,
    fonts: { display: "Inter", body: "Inter", mono: "JetBrains Mono" },
    viewports: { Mobile: 412, Tablet: 768, Desktop: 1440, Wide: 1920 },
  });
  expect(() => validateSettings(DEFAULT_SETTINGS)).not.toThrow();
});
test("a lowercase brand colour is accepted", () => {
  expect(() => validateSettings(withSetting({ brandColour: "#9d48c3" }))).not.toThrow();
});
test.each([
  ["brandColour", { brandColour: "#FFF" }],
  ["brandColour", { brandColour: "9D48C3" }],
  ["brandColour", { brandColour: "" }],
  ["baseline", { baseline: 20 }],
  ["fonts.body", { fonts: { ...DEFAULT_SETTINGS.fonts, body: "  " } }],
  ["viewports.Tablet", { viewports: { ...DEFAULT_SETTINGS.viewports, Tablet: 768.5 } }],
  ["viewports.Mobile", { viewports: { ...DEFAULT_SETTINGS.viewports, Mobile: 0 } }],
  ["viewports.Wide", { viewports: { ...DEFAULT_SETTINGS.viewports, Wide: NaN } }],
])("a bad %s is named in the error", (setting, change) => {
  const run = () => validateSettings(withSetting(change));
  expect(run).toThrow(SettingError);
  expect(run).toThrow(expect.objectContaining({ setting }));
});
```

- [ ] **Step 3: Run and see them fail**

Run: `pnpm test tests/generator/settings.test.ts`
Expected: FAIL, `settings` not found.

- [ ] **Step 4: Implement `seed.ts` and `settings.ts`**

`DEFAULT_SETTINGS` reads every value from `seed` (`color.brand.primary.500`, `font.family.*`, each mode's `grid.viewport`), so no value is typed twice; the baseline 24 is the one literal. Brand colour: `#` and six hex digits, either case. Viewports: whole numbers above 0. Fonts: not blank.

- [ ] **Step 5: Verify and commit**

Run: `pnpm typecheck && pnpm test`
Expected: all pass.

```bash
git add -A && git commit -m "feat: add generator settings with defaults from the seed"
```

---

### Task 2: Baseline scaling and rounding

**Files:**
- Create: `src/generator/rounding.ts`, `src/generator/scale.ts`
- Modify: spec section 4 (decisions 1 and 2)
- Test: `tests/generator/scale.test.ts`

**Interfaces:**
- Consumes: `Token`, `TokenMap`, `seed`, `Baseline`, `BASELINES`.
- Produces:

```ts
// rounding.ts
export function roundFontSize(px: number): number;  // nearest whole, halves up
export function floorColumn(px: number): number;
// scale.ts
export function scaleCore(core: TokenMap, baseline: Baseline): TokenMap; // new map; input untouched
```

- [ ] **Step 1: Write the failing tests**

```ts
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
// Sizes in order 2xs xs sm md lg xl 2xl 3xl 4xl 5xl 6xl
test.each([
  [12, [6, 6, 7, 8, 9, 10, 12, 15, 18, 24, 30]],
  [18, [8, 9, 11, 12, 14, 15, 18, 23, 27, 36, 45]],
  [30, [14, 15, 18, 20, 23, 25, 30, 38, 45, 60, 75]],
  [36, [17, 18, 21, 24, 27, 30, 36, 45, 54, 72, 90]],
  [48, [22, 24, 28, 32, 36, 40, 48, 60, 72, 96, 120]],
] as const)("font sizes at baseline %i round to whole pixels", (baseline, sizes) => {
  const got = [...at(baseline)].filter(([p]) => p.startsWith("font.size.")).map(([, t]) => t.$value);
  expect(got).toEqual(sizes);
});
test.each(BASELINES)("line heights, space-after, icons and controls are whole at baseline %i", (baseline) => {
  for (const [path, token] of at(baseline))
    if (/^(font\.(lineHeight|spaceAfter)|size\.(icon|control))\./.test(path)) {
      expect(token.$value, path).toBe((Number(value(seed.core, path)) * baseline) / 24);
      expect(Number.isInteger(token.$value), path).toBe(true);
    }
});
test("rhythm fractions and space.half keep exact decimals", () => {
  const m = at(18);
  expect(["half", "third", "quarter", "eighth"].map((f) => value(m, `rhythm.${f}`))).toEqual([9, 6, 4.5, 2.25]);
  expect(value(m, "space.half")).toBe(1.5);
});
test("everything else stays fixed", () => {
  const m = at(48);
  for (const [path, token] of seed.core)
    if (/^(color|radius|borderWidth|opacity|duration|easing|breakpoint|text)\.|^font\.(family|weight|letterSpacing)\.|^size\.(container|panel)\.|^space\.px$/.test(path))
      expect(m.get(path), path).toEqual(token);
});
test("a token in an unknown group is named", () => {
  const odd = flattenTokens({ mystery: { a: { $value: 1, $type: "spacing" } } });
  expect(() => scaleCore(odd, 24)).toThrow("mystery.a");
});
```

- [ ] **Step 2: Run and see them fail**

Run: `pnpm test tests/generator/scale.test.ts`
Expected: FAIL, `scale` not found.

- [ ] **Step 3: Implement**

`scale.ts` holds one table from path prefix to `"scale"`, `"scale-font-size"` or `"fixed"`; the longest matching prefix wins, and no match throws an error naming the token. Compute `value * baseline / 24` in that order: every result is then exact.

- [ ] **Step 4: Record the decisions in spec section 4**

In the "Values that scale" bullet, add "icon and control sizes" after "rhythm steps". In the "Fixed" bullet, add "container and panel sizes, `space.px`". In the rhythm fractions bullet, add that `space.half` keeps exact decimals too.

- [ ] **Step 5: Verify and commit**

Run: `pnpm typecheck && pnpm test`
Expected: all pass.

```bash
git add -A && git commit -m "feat: scale core tokens with the baseline unit"
```

---

### Task 3: Grid maths

**Files:**
- Create: `src/generator/grid.ts`
- Test: `tests/generator/grid.test.ts`

**Interfaces:**
- Consumes: `floorColumn`, `SettingError`, `GridMode`, `seed`, `scaleCore`, `TokenMap`.
- Produces:

```ts
export type GridLayout = {
  viewport: number; columns: number; gutter: number;
  column: number; used: number; margin: number; // margin after leftover pixels
};
export type Fallback = { mode: GridMode; fraction: string; columns: number };
export function layoutGrid(mode: GridMode, input: { viewport: number; columns: number; margin: number; gutter: number }): GridLayout;
export function spanWidth(layout: GridLayout, n: number): number; // n clamped to columns
export function generateGrid(mode: GridMode, viewport: number, core: TokenMap): { tokens: TokenMap; layout: GridLayout; fallbacks: Fallback[] };
```

`core` is the scaled core map. `generateGrid` starts from the mode's seed tokens and changes only: `grid.viewport`; `grid.margin` (decision 3); and adds `grid.span.1` to `grid.span.12` as `{ $value, $type: "sizing" }`.

- [ ] **Step 1: Write the failing tests**

```ts
const mobile = (viewport: number) => layoutGrid("Mobile", { viewport, columns: 4, margin: 16, gutter: 16 });

// The spec's worked examples.
test.each([
  [412, 83, 380, 16],
  [440, 90, 408, 16],
  [393, 78, 360, 16.5],
])("Mobile at %i", (viewport, column, used, margin) => {
  expect(mobile(viewport)).toEqual({ viewport, columns: 4, gutter: 16, column, used, margin });
});
test.each([
  [24, [[83, 16], [67, 32], [82, 96], [122, 96]]],
  [18, [[88, 12], [74, 25], [91, 75], [131, 75]]],
  [48, [[63, 32], [38, 64], [44, 192], [84, 192]]],
] as const)("column and margin for the default viewports at baseline %i", (baseline, expected) => {
  const core = scaleCore(seed.core, baseline);
  const got = GRID_MODES.map((m) => generateGrid(m, DEFAULT_SETTINGS.viewports[m], core).layout);
  expect(got.map((l) => [l.column, l.margin])).toEqual(expected);
});
test.each(BASELINES)("layouts fill the viewport and spans are whole at baseline %i", (baseline) => {
  const core = scaleCore(seed.core, baseline);
  for (const mode of GRID_MODES)
    for (let viewport = 1000; viewport < 1100; viewport++) {
      const { layout } = generateGrid(mode, viewport, core);
      expect(layout.used + 2 * layout.margin).toBe(viewport);
      expect(Number.isInteger(spanWidth(layout, 5))).toBe(true);
    }
});
test("spans count gutters and clamp to the column count", () => {
  expect([1, 2, 4, 12].map((n) => spanWidth(mobile(412), n))).toEqual([83, 182, 380, 380]);
});
test("the margin keeps its alias unless pixels are left over", () => {
  const margin = (v: number) => generateGrid("Mobile", v, seed.core).tokens.get("grid.margin")?.$value;
  expect([margin(412), margin(393)]).toEqual(["{space.4}", 16.5]);
});
test("a fraction falls back exactly when it doesn't divide the columns", () => {
  const parts = { half: 2, third: 3, quarter: 4, sixth: 6, twelfth: 12 };
  for (const mode of GRID_MODES) {
    const { fallbacks, layout } = generateGrid(mode, DEFAULT_SETTINGS.viewports[mode], seed.core);
    const expected = Object.entries(parts).filter(([, n]) => layout.columns % n !== 0)
      .map(([fraction]) => ({ mode, fraction, columns: layout.columns }));
    expect(fallbacks).toEqual(expected);
  }
});
test("the narrowest workable viewport has 1px columns; one less names the setting", () => {
  const core = scaleCore(seed.core, 48);
  expect(generateGrid("Desktop", 924, core).layout.column).toBe(1);
  expect(() => generateGrid("Desktop", 923, core)).toThrow(
    expect.objectContaining({ setting: "viewports.Desktop", message: expect.stringContaining("924") }),
  );
});
```

The 1000–1099 sweep runs Desktop and Wide at baseline 48, which need 924, so every case is valid.

- [ ] **Step 2: Run and see them fail**

Run: `pnpm test tests/generator/grid.test.ts`
Expected: FAIL, `grid` not found.

- [ ] **Step 3: Implement `grid.ts`** with the formulas in spec section 6, word for word. The minimum viewport is `2 × margin + (columns − 1) × gutter + columns`. Margin and gutter numbers come from following the seed's aliases through `core`. A fallback is a fraction other than `full` whose alias points at the full column count.

- [ ] **Step 4: Verify and commit**

Run: `pnpm typecheck && pnpm test`
Expected: all pass.

```bash
git add -A && git commit -m "feat: add grid maths with fraction fallbacks"
```

---

### Task 4: Text styles and scopes

Scoping isn't in Prompt 1, but the spec says it comes from the generator's output and Prompt 2 relies on that. The rules come from the archived generator's `build.py` at commit `2937490`.

**Files:**
- Create: `src/generator/text-styles.ts`, `src/generator/scopes.ts`
- Test: `tests/generator/text-styles.test.ts`, `tests/generator/scopes.test.ts`

**Interfaces:**
- Consumes: `Token`, `TokenMap`, `seed`.
- Produces:

```ts
// text-styles.ts
export type TextStyle = {
  name: string;        // "Heading/XL"
  path: string;        // "text.heading-xl"
  description?: string;
  textCase: "ORIGINAL" | "UPPER";
  // aliases, e.g. "{font.size.4xl}", so step 4 can bind them to variables
  fontFamily: string; fontWeight: string; fontSize: string; lineHeight: string; letterSpacing: string;
};
export function textStyles(core: TokenMap): TextStyle[]; // seed order
// scopes.ts
export type Layer = "primitives" | "semantic" | "component" | "grid";
export function scopesFor(path: string, token: Token, layer: Layer): readonly VariableScope[];
```

`VariableScope` is a type from the Figma typings, so nothing from Figma exists at run time.

- [ ] **Step 1: Write the failing tests**

```ts
// text-styles.test.ts
test("names follow the spec", () => {
  expect(textStyles(seed.core).map((s) => s.name)).toEqual([
    "Display", "Heading/XL", "Heading/LG", "Heading/MD", "Heading/SM",
    "Body/LG", "Body/MD", "Body/SM", "Label/MD", "Label/SM", "Overline", "Code",
  ]);
});
test("styles keep aliases and text case", () => {
  expect(textStyles(seed.core).find((s) => s.name === "Overline")).toEqual({
    name: "Overline", path: "text.overline", description: "Eyebrows and section markers.", textCase: "UPPER",
    fontFamily: "{font.family.body}", fontWeight: "{font.weight.medium}", fontSize: "{font.size.2xs}",
    lineHeight: "{font.lineHeight.2xs}", letterSpacing: "{font.letterSpacing.wider}",
  });
});
test("a text token without a style name is named", () => {
  const odd = flattenTokens({ text: { odd: { $type: "typography", $value: {} } } });
  expect(() => textStyles(odd)).toThrow("text.odd");
});

// scopes.test.ts
test.each([
  ["color.brand.primary.500", "color", "primitives", ["ALL_SCOPES"]],
  ["bg.surface", "color", "semantic", ["FRAME_FILL", "SHAPE_FILL"]],
  ["action.primary.fg", "color", "semantic", ["TEXT_FILL", "STROKE_COLOR", "SHAPE_FILL"]],
  ["status.danger.border", "color", "semantic", ["STROKE_COLOR"]],
  ["focus.ring", "color", "semantic", ["STROKE_COLOR", "EFFECT_COLOR"]],
  ["space.4", "spacing", "primitives", ["GAP", "WIDTH_HEIGHT"]],
  ["radius.md", "borderRadius", "primitives", ["CORNER_RADIUS"]],
  ["font.lineHeight.md", "lineHeights", "primitives", ["LINE_HEIGHT"]],
] as const)("%s", (path, $type, layer, expected) => {
  expect(scopesFor(path, { $value: "", $type }, layer)).toEqual(expected);
});
test("a semantic colour or a type with no rule is named", () => {
  expect(() => scopesFor("odd.thing", { $value: "", $type: "color" }, "semantic")).toThrow("odd.thing");
  expect(() => scopesFor("odd.type", { $value: 1, $type: "mystery" }, "primitives")).toThrow("odd.type");
});
```

- [ ] **Step 2: Run and see them fail**

Run: `pnpm test tests/generator/text-styles.test.ts tests/generator/scopes.test.ts`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement**

Colour rules, where `*` is one segment and a rule also covers longer paths. No path matches two rules:

| Scopes | Rules |
|---|---|
| `FRAME_FILL`, `SHAPE_FILL` | `bg`, `action.*.bg`, `action.*.bg-hover`, `action.*.bg-active`, `action.*.bg-disabled`, `brand.*.fill`, `brand.*.surface`, `highlight.*.fill`, `highlight.*.surface`, `status.*.solid`, `status.*.surface`, `field.bg`, `field.bg-disabled`, `card.bg`, `input.bg`, `menu.bg`, `modal.bg`, `modal.scrim` |
| `TEXT_FILL`, `STROKE_COLOR`, `SHAPE_FILL` | `fg`, `action.*.fg`, `action.*.fg-disabled`, `brand.*.fg`, `highlight.*.fg`, `status.*.fg`, `status.*.solid-fg`, `field.fg`, `field.placeholder`, `input.fg`, `input.placeholder` |
| `STROKE_COLOR` | `border`, `action.*.border`, `status.*.border`, `field.border`, `field.border-error`, `field.border-focus`, `field.border-hover`, `card.border`, `input.border` |
| `STROKE_COLOR`, `EFFECT_COLOR` | `focus` |

Colour primitives: `ALL_SCOPES`. Other types: `spacing` → `GAP`, `WIDTH_HEIGHT`; `sizing` and `dimension` → `WIDTH_HEIGHT`; `borderRadius` → `CORNER_RADIUS`; `borderWidth` → `STROKE_FLOAT`; `fontSizes` → `FONT_SIZE`; `opacity` → `OPACITY`; `fontFamilies` → `FONT_FAMILY`; `fontWeights` → `FONT_STYLE`; `lineHeights` → `LINE_HEIGHT`; `letterSpacing` → `LETTER_SPACING`. The last two were `ALL_SCOPES` in the old generator, which offered them in every number picker.

- [ ] **Step 4: Verify and commit**

Run: `pnpm typecheck && pnpm test`
Expected: all pass.

```bash
git add -A && git commit -m "feat: add text style definitions and variable scopes"
```

---

### Task 5: `generate(settings)`

**Files:**
- Create: `src/generator/index.ts`
- Test: `tests/generator/generate.test.ts`

**Interfaces:**
- Consumes: everything above, and `buildRamp(seedHex, referenceRamp)` from `seed/color.js`.
- Produces (what steps 2–4 build on):

```ts
export type TokenSet = {
  primitives: TokenMap;                          // core, without the text.* tokens
  semantic: Record<"Light" | "Dark", TokenMap>;
  component: TokenMap;
  grid: Record<GridMode, TokenMap>;
  textStyles: TextStyle[];
  scopes: ReadonlyMap<string, readonly VariableScope[]>; // by token path
  layouts: Record<GridMode, GridLayout>;         // for the panel
  fallbacks: Fallback[];                         // Mobile first
};
export function generate(settings: Settings): TokenSet; // throws SettingError
```

Also re-exports `Settings`, `DEFAULT_SETTINGS`, `BASELINES`, `GRID_MODES` and `SettingError`.

`boxShadow` and `other` tokens (elevation, duration, easing) stay in the maps but get no scopes: Figma has no variable type for them.

- [ ] **Step 1: Write the failing tests**

```ts
const defaults = generate(DEFAULT_SETTINGS);
const withoutSpans = (map: TokenMap) => new Map([...map].filter(([p]) => !/^grid\.span\.\d+$/.test(p)));
const withoutText = (map: TokenMap) => new Map([...map].filter(([p]) => !p.startsWith("text.")));
const ramp = (set: TokenSet) => [...set.primitives].filter(([p]) => p.startsWith("color.brand.primary.")).map(([, t]) => t.$value);

test("default settings reproduce the seed exactly", () => {
  expect(defaults.primitives).toEqual(withoutText(seed.core));
  expect(defaults.semantic).toEqual(seed.semantic);
  expect(defaults.component).toEqual(seed.component);
  for (const mode of GRID_MODES) expect(withoutSpans(defaults.grid[mode])).toEqual(seed.grid[mode]);
  expect(defaults.textStyles).toHaveLength(12);
});
test("a new brand colour changes only the primary ramp", () => {
  const set = generate({ ...DEFAULT_SETTINGS, brandColour: "#4a63f0" });
  expect(set.primitives.get("color.brand.primary.500")?.$value).toBe("#4A63F0");
  const changed = [...set.primitives].filter(([p, t]) => t.$value !== defaults.primitives.get(p)?.$value);
  expect(changed.every(([p]) => p.startsWith("color.brand.primary."))).toBe(true);
});
test.each(["#FFFFFF", "#000000", "#808080"])("brand colour %s gives 11 valid colours", (brandColour) => {
  const colours = ramp(generate({ ...DEFAULT_SETTINGS, brandColour }));
  expect(colours).toHaveLength(11);
  for (const colour of colours) expect(colour).toMatch(/^#[0-9A-F]{6}$/);
});
test("font settings feed the three family tokens", () => {
  const fonts = { display: "Roboto", body: "Arial", mono: "Courier" };
  const { primitives } = generate({ ...DEFAULT_SETTINGS, fonts });
  expect(["display", "body", "mono"].map((r) => primitives.get(`font.family.${r}`)?.$value))
    .toEqual(["Roboto", "Arial", "Courier"]);
});
test.each(BASELINES)("every alias resolves at baseline %i", (baseline) => {
  const set = generate({ ...DEFAULT_SETTINGS, baseline });
  for (const mode of ["Light", "Dark"] as const) {
    const pool = new Map([...set.primitives, ...set.semantic[mode], ...set.component]);
    expect(checkAliases(pool, pool)).toEqual([]);
  }
  for (const mode of GRID_MODES)
    expect(checkAliases(set.grid[mode], new Map([...set.primitives, ...set.grid[mode]]))).toEqual([]);
});
test("a viewport reaches its own mode only", () => {
  const set = generate({ ...DEFAULT_SETTINGS, viewports: { ...DEFAULT_SETTINGS.viewports, Mobile: 393 } });
  expect(set.grid.Mobile.get("grid.viewport")?.$value).toBe(393);
  expect(set.layouts.Mobile.margin).toBe(16.5);
  expect(set.grid.Tablet).toEqual(defaults.grid.Tablet);
});
test("fallbacks list thirds, sixths and twelfths on Mobile and Tablet", () => {
  expect(defaults.fallbacks.map((f) => `${f.mode} ${f.fraction}`)).toEqual([
    "Mobile third", "Mobile sixth", "Mobile twelfth", "Tablet third", "Tablet sixth", "Tablet twelfth",
  ]);
});
test("every variable has scopes; shadows, durations and easings have none", () => {
  const all = [defaults.primitives, defaults.semantic.Light, defaults.component, defaults.grid.Mobile];
  for (const [path, token] of all.flatMap((m) => [...m]))
    expect(defaults.scopes.has(path), path).toBe(!["boxShadow", "other"].includes(token.$type));
});
test("changed settings leave no trace in later results", () => {
  generate({ brandColour: "#00AA00", baseline: 48, fonts: { display: "A", body: "B", mono: "C" },
    viewports: { Mobile: 360, Tablet: 800, Desktop: 1280, Wide: 2560 } });
  expect(generate(DEFAULT_SETTINGS)).toEqual(defaults);
});
test("bad settings are named", () => {
  expect(() => generate({ ...DEFAULT_SETTINGS, brandColour: "#FFF" }))
    .toThrow(expect.objectContaining({ setting: "brandColour" }));
});
test("the bundled generator runs with no Node or Figma globals", async () => {
  // esbuild: stdin `import { generate, DEFAULT_SETTINGS } from "./src/generator"; globalThis.count = generate(DEFAULT_SETTINGS).primitives.size`
  // with the build's options (iife, es2017); run in vm.createContext({})
  expect(context.count).toBe(defaults.primitives.size);
});
```

- [ ] **Step 2: Run and see them fail**

Run: `pnpm test tests/generator/generate.test.ts`
Expected: FAIL, `src/generator` not found.

- [ ] **Step 3: Implement `index.ts`**

Order: validate → scale core → replace the primary ramp and font families → grid per mode → text styles → scopes. The reference ramp is always the seed's primary ramp. Replace values by building new token objects; never write to a seed object.

- [ ] **Step 4: Verify and commit**

Run: `pnpm typecheck && pnpm test && pnpm build`
Expected: all pass. `dist/code.js` is unchanged in size, because the plugin doesn't import the generator until step 2.

```bash
git add -A && git commit -m "feat: add generate(settings)"
```

- [ ] **Step 5: Open the pull request once Troy agrees**

Use superpowers:finishing-a-development-branch.

## For later steps

- **Step 2 (sync):** `grid.margin` can be an alias in one mode and a number in another. `boxShadow` and `other` tokens aren't variables and must be skipped. The spec has no plan for elevation as effect styles.
- **Step 4 (text styles):** letter spacing values are percentages (`"-2%"`), which the old generator said Figma variables couldn't hold. `font.spaceAfter.*` scales but belongs to no text style, as the spec's list of bound properties leaves it out.
