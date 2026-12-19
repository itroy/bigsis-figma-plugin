# Plugin Step 0: Repo Setup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A repo that builds a Figma plugin opening an empty panel, holds the seeded Big Sis tokens, and runs tests and build on every pull request.

**Architecture:** Two TypeScript entries (`src/code.ts` for Figma's main thread, `src/ui/main.ts` for the panel) are bundled by one build script into `dist/code.js` and `dist/ui.html`. Token JSON and `color.js` live in `seed/`, copied once from the archived generator. Tests check the seed and the build output.

**Tech Stack:** TypeScript 7, Node 24, pnpm 11, esbuild, Vitest, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-19-bigsis-figma-plugin-design.md`

## Approved by Troy

Troy approved every recommendation below on 2026-12-19: the dependencies, the
placeholder slots, the `hero` renames and the interim plugin name.

### Dependencies (all development-only; nothing ships in the plugin)

| Package | What it's for | Alternative | Recommendation |
|---|---|---|---|
| `esbuild` ^0.28.2 | **Bundler.** Turns the TypeScript into `code.js` and the panel script | **Vite** 8: adds a dev server and hot reload, but Figma needs one self-contained HTML file, so it also needs `vite-plugin-singlefile` and two build configs | esbuild: one short script covers both outputs |
| `vitest` ^5.1.2 | **Test framework** | **`node:test`**: built into Node, so no dependency, but its JSON and TypeScript import rules differ from the bundler's | Vitest: imports the seed as the plugin will, and suits step 1's table tests. It brings Vite in as its own dependency |
| `typescript` ^7.1.2 | Type checking (esbuild strips types, it doesn't check them) | None practical | Add |
| `@figma/plugin-typings` ^1.143.0 | Types for the Figma Plugin API | Hand-written types | Add |
| `@types/node` ^24 | Types for the build script and tests | Untyped build script | Add |

### Seeding choices the spec leaves open

1. **Placeholder brand slots.** Each of the 11 steps gets `$value` `#FF00FF` (magenta) and `$description` `TODO-TROY`. Alternative: the text `TODO-TROY` as the value itself. Rejected because it isn't a colour, so Apply would fail in Figma.
2. **`hero` inside token names.** Semantic files have tokens *named* `brand.hero.surface`, `.fill`, `.fg` and `fg.on-brand-hero`, as well as aliases to `color.brand.hero`. The plan renames these to `brand.primary.*` and `fg.on-brand-primary` too.
3. **Plugin name.** `manifest.json` uses `BIGSIS TODO-TROY` until Troy supplies the name shown in Figma's menu.

## Global Constraints

- TypeScript everywhere. Node 24. pnpm. (`seed/color.js` is the one exception: the spec has it copied.)
- Figma Plugin API only. No Figma REST API, no third-party plugins, no local server.
- Token values live only in the seed files and the generator.
- Token format is DTCG (`$value` / `$type`).
- Errors name the setting or the token.
- User-facing copy is `TODO-TROY`; never write it.
- Never commit to main. All work is on `setup/repo`.
- No dependency beyond the table above.
- Do not set `"type": "module"` in `package.json`: `seed/color.js` is CommonJS/UMD and bundlers would misread it.

## Review Focus

1. Panel code containing `$&` or `</script>`: the built `ui.html` keeps the code intact and the script isn't cut short. (Task 1)
2. A broken alias inside a composite value (a `typography` or `boxShadow` token): reported by token name, not skipped. (Task 2)
3. Aliases that point at each other in a loop: reported, not an endless loop. (Task 2)
4. A token present in Light but missing in Dark, or the reverse: the test fails and names it. (Task 3)
5. Troy replaces some placeholder colours but not others, or mistypes a hex: finished slots pass, the bad step is named. (Task 3)

## File Structure

| File | Responsibility |
|---|---|
| `manifest.json` | Tells Figma where the built files are |
| `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `tsconfig.json`, `vitest.config.ts`, `.gitignore` | Tooling |
| `src/code.ts` | Main-thread entry: opens the panel |
| `src/ui/index.html`, `src/ui/main.ts` | Panel template and entry |
| `scripts/build.mts` | Builds `dist/` |
| `seed/**` | Token source, plus `color.js` and its types `color.d.ts` |
| `tests/support/tokens.ts` | Flatten tokens, check aliases (test helper only) |
| `tests/build.test.ts`, `tests/support/tokens.test.ts`, `tests/seed.test.ts` | Tests |
| `.github/workflows/ci.yml` | CI |

---

### Task 1: Plugin scaffold and build

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, `manifest.json`, `src/code.ts`, `src/ui/index.html`, `src/ui/main.ts`, `scripts/build.mts`
- Test: `tests/build.test.ts`

**Interfaces:**
- Produces: `buildPlugin(outDir: string): Promise<void>` and `inlineScript(template: string, js: string): string` from `scripts/build.mts`; commands `pnpm build`, `pnpm test`, `pnpm typecheck`.

- [ ] **Step 1: Commit the plan and note**

```bash
git add docs && git commit -m "docs: add step 0 plan and default ramp note"
```

- [ ] **Step 2: Add tooling config**

`package.json`: `name` `bigsis-figma-plugin`, `private` true, `packageManager` `pnpm@11.24.0`, `engines.node` `>=24`, and scripts:

```json
{ "build": "node scripts/build.mts", "test": "vitest run", "typecheck": "tsc --noEmit" }
```

`pnpm-workspace.yaml` (without this, `pnpm install` exits with an error; esbuild works without its install script):

```yaml
allowBuilds:
  esbuild: false
```

`tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "es2022",
    "module": "esnext",
    "moduleResolution": "bundler",
    "lib": ["es2022", "dom"],
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noEmit": true,
    "resolveJsonModule": true,
    "allowImportingTsExtensions": true,
    "skipLibCheck": true,
    "types": ["node", "@figma/plugin-typings"]
  },
  "include": ["src", "tests", "scripts", "seed/*.d.ts", "vitest.config.ts"]
}
```

`vitest.config.ts`: `test.include` is `["tests/**/*.test.ts"]`, so runs from the main checkout don't pick up tests inside worktrees.

`.gitignore`: `node_modules/`, `dist/`, `.claude/worktrees/`, `.DS_Store`.

Then run: `pnpm add -D esbuild@^0.28.2 vitest@^5.1.2 typescript@^7.1.2 @figma/plugin-typings@^1.143.0 @types/node@^24`
Expected: exits 0 and writes `pnpm-lock.yaml`.

- [ ] **Step 3: Write the failing tests** in `tests/build.test.ts`

Build once into a temp folder in `beforeAll`. Run built scripts with `node:vm`.

```ts
test("code.js opens the panel with the built HTML", () => {
  // context: { __html__: "<panel>", figma: { showUI: vi.fn() } }
  expect(showUI).toHaveBeenCalledWith("<panel>", { width: 360, height: 640 });
});

test("ui.html shows one TODO-TROY heading and nothing else", () => {
  // context: a stub document recording createElement and body.append calls
  expect(appended).toEqual([{ tag: "h1", textContent: "TODO-TROY" }]);
});

test("ui.html loads nothing external", () => {
  expect(html).not.toMatch(/\b(src|href)=/);
  expect(html).not.toContain("/* BUNDLE */");
});

test("inlineScript keeps $& and </script> in panel code intact", () => {
  const out = inlineScript("<script>/* BUNDLE */</script>", 'a("$&</script>")');
  expect(out).toBe('<script>a("$&<\\/script>")</script>');
});

test("inlineScript names the file when the marker is missing", () => {
  expect(() => inlineScript("<p></p>", "x")).toThrow("src/ui/index.html");
});

test("manifest points at the build output and blocks network access", () => {
  expect(manifest).toMatchObject({
    main: "dist/code.js",
    ui: "dist/ui.html",
    editorType: ["figma"],
    documentAccess: "dynamic-page",
    networkAccess: { allowedDomains: ["none"] },
  });
});
```

- [ ] **Step 4: Run and see them fail**

Run: `pnpm test`
Expected: FAIL, `scripts/build.mts` not found.

- [ ] **Step 5: Implement**

- `manifest.json`: the fields tested above, plus `"name": "BIGSIS TODO-TROY"` and `"api": "1.0.0"`. No `id`: Figma issues one when the plugin is registered.
- `src/code.ts`: one `figma.showUI(__html__, …)` call.
- `src/ui/index.html`: minimal HTML document whose body holds only `<script>/* BUNDLE */</script>`.
- `src/ui/main.ts`: creates the `h1` and appends it to `document.body`.
- `scripts/build.mts`: esbuild with `bundle`, `format: "iife"`, `target: "es2017"`, `write: false`. `inlineScript` requires the marker exactly once, escapes `</script` as `<\/script`, and replaces with a function so `$&` isn't interpreted. Resolve source paths from the script's own location. Build to `dist/` only when run directly (`import.meta.main`).

- [ ] **Step 6: Verify**

Run: `pnpm typecheck && pnpm test && pnpm build && ls dist`
Expected: no type errors, 6 tests pass, `code.js` and `ui.html` listed.

- [ ] **Step 7: Commit**

```bash
git add -A && git commit -m "feat: scaffold plugin with empty panel and build"
```

---

### Task 2: Alias checker for tests

**Files:**
- Create: `tests/support/tokens.ts`
- Test: `tests/support/tokens.test.ts`

**Interfaces:**
- Produces:

```ts
export type Token = { $value: unknown; $type: string; $description?: string };
export type TokenMap = ReadonlyMap<string, Token>; // key: dotted path, e.g. "color.brand.primary.500"
export function flattenTokens(tree: object): TokenMap;
export function findAliases(value: unknown): string[]; // paths inside {…}, at any depth
export function checkAliases(tokens: TokenMap, pool: TokenMap, derived?: ReadonlySet<string>): string[];
```

`checkAliases` follows every alias in `tokens` through `pool` and returns one message per problem; an empty array means all resolve. Paths in `derived` count as resolved.

- [ ] **Step 1: Write the failing tests**

```ts
// t(value) is shorthand for { $value: value, $type: "x" }
test("flattenTokens uses dotted paths and ignores $ keys on groups", () => {
  const map = flattenTokens({ a: { $description: "group", b: t(1) } });
  expect([...map.keys()]).toEqual(["a.b"]);
});
test("findAliases looks inside objects and arrays", () => {
  expect(findAliases([{ color: "{a.b}", x: 1 }, { font: "{c}" }])).toEqual(["a.b", "c"]);
});
test("a missing target names the token and the alias", () => {
  const m = flattenTokens({ a: t("{nope}") });
  expect(checkAliases(m, m)).toEqual(["a: alias {nope} does not exist"]);
});
test("a missing target inside a composite value is reported", () => {
  const m = flattenTokens({ text: t({ fontFamily: "{nope}" }) });
  expect(checkAliases(m, m)).toEqual(["text: alias {nope} does not exist"]);
});
test("a loop is reported", () => {
  const m = flattenTokens({ a: t("{b}"), b: t("{a}") });
  expect(checkAliases(m, m)).toEqual(["a: alias loop a > b > a", "b: alias loop b > a > b"]);
});
test("chains and derived paths resolve", () => {
  const m = flattenTokens({ a: t("{b}"), b: t(1), c: t("{d}") });
  expect(checkAliases(m, m, new Set(["d"]))).toEqual([]);
});
```

- [ ] **Step 2: Run and see them fail**

Run: `pnpm test tests/support`
Expected: FAIL, `./tokens` not found.

- [ ] **Step 3: Implement `tests/support/tokens.ts`** to the signatures above.

- [ ] **Step 4: Verify**

Run: `pnpm typecheck && pnpm test`
Expected: 12 tests pass.

- [ ] **Step 5: Commit**

```bash
git add tests && git commit -m "test: add token alias checker"
```

---

### Task 3: Seed data

**Files:**
- Create: `seed/core.json`, `seed/component.json`, `seed/color.js`, `seed/color.d.ts`, `seed/semantic/{light,dark}.json`, `seed/grid/{mobile,tablet,desktop,wide}.json`
- Test: `tests/seed.test.ts`

**Interfaces:**
- Consumes: `flattenTokens`, `checkAliases` (Task 2).
- Produces: the seed files, and from `seed/color.js`:
  `buildRamp(seedHex: string, referenceRamp: Record<string, string>): { ramp: Record<string, string>; anchor: string }`

**Know before starting:** grid files alias `grid.span.1` to `grid.span.12`, which exist in no file. The old generator computed them, and step 1's grid maths will here. They are passed as `derived`, up to each mode's own column count and no further.

- [ ] **Step 1: Copy the files unchanged and commit**

Pinned to a commit, so the copy is repeatable. Committing first makes the seeding changes visible as their own diff.

```bash
REF=293749059766d88b152b108d16f8edbe06e6b030
mkdir -p seed/semantic seed/grid
for f in core.json component.json color.js semantic/light.json semantic/dark.json grid/mobile.json grid/tablet.json grid/desktop.json grid/wide.json; do
  curl -fsSL "https://raw.githubusercontent.com/itroy/figma-tokens-generator/$REF/$f" -o "seed/$f" || exit 1
done
git add seed && git commit -m "chore: copy seed from figma-tokens-generator@2937490"
```

Add `seed/color.d.ts` declaring only `buildRamp`.

- [ ] **Step 2: Write the failing tests** in `tests/seed.test.ts`

Import the JSON files directly, so a file that doesn't parse fails the run.

```ts
const STEPS = ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"];
const SLOTS = ["primary", "complementary", "muted", "flipped", "zany"];

// For light and dark: pool = core + that mode + component; check all three files' tokens.
test.each(["light", "dark"])("every alias resolves in %s", (mode) => {
  expect(checkAliases(pool(mode), pool(mode))).toEqual([]);
});
// For each grid file: pool = core + grid file; derived = grid.span.1 … grid.span.{columns}.
test.each([["mobile", 4], ["tablet", 8], ["desktop", 12], ["wide", 12]])(
  "every alias resolves in grid/%s (%i columns)", (mode, columns) => {
    expect(grid(mode).get("grid.columns")?.$value).toBe(columns);
    expect(checkAliases(grid(mode), gridPool(mode), spans(columns))).toEqual([]);
  });
test("light and dark define the same tokens", () => {
  expect([...light.keys()].sort()).toEqual([...dark.keys()].sort());
});
test("no reference to hero remains in names, aliases or descriptions", () => {
  // raw text of every seed JSON file; case-sensitive, as core's "Hero and marketing headlines" is prose
  expect(raw).not.toMatch(/hero/);
});
test("semantic brand tokens are renamed", () => {
  for (const m of [light, dark])
    for (const k of ["brand.primary.surface", "brand.primary.fill", "brand.primary.fg", "fg.on-brand-primary"])
      expect(m.has(k), k).toBe(true);
});
test("the primary ramp keeps the seeded values", () => {
  expect(core.get("color.brand.primary.500")?.$value).toBe("#4A63F0");
  expect(core.get("color.brand.primary.600")?.$value).toBe("#3949D6");
});
test("brand slots are exactly the five in the spec", () => {
  expect(Object.keys(coreJson.color.brand)).toEqual(SLOTS);
});
test.each(SLOTS)("slot %s has every step, each a hex colour", (slot) => {
  expect(Object.keys(coreJson.color.brand[slot])).toEqual(STEPS);
  for (const s of STEPS)
    expect(core.get(`color.brand.${slot}.${s}`)?.$value, `${slot}.${s}`).toMatch(/^#[0-9A-F]{6}$/);
});
test("magenta placeholders are always marked TODO-TROY, and real values never are", () => {
  for (const [path, token] of core)
    if (path.startsWith("color.brand."))
      expect(token.$description === "TODO-TROY", path).toBe(token.$value === "#FF00FF");
});
test("font family defaults", () => {
  expect(["display", "body", "mono"].map((f) => core.get(`font.family.${f}`)?.$value))
    .toEqual(["Inter", "Inter", "JetBrains Mono"]);
});
test("color.js loads and anchors on the seed colour", () => {
  const { ramp, anchor } = buildRamp("#4A63F0", primaryRamp);
  expect(anchor).toBe("500");
  expect(ramp["500"]).toBe("#4A63F0");
});
```

- [ ] **Step 3: Run and see them fail**

Run: `pnpm test tests/seed.test.ts`
Expected: FAIL on the hero, rename, slot and font tests. The alias, light/dark and grid tests already pass.

- [ ] **Step 4: Apply the three seeding changes**

Every lowercase `hero` in these files is the slot name, so a plain replace is safe. `sed -i ''` is the macOS form.

```bash
sed -i '' 's/hero/primary/g' seed/core.json seed/semantic/light.json seed/semantic/dark.json
node -e '
const fs = require("fs"), f = "seed/core.json", core = JSON.parse(fs.readFileSync(f, "utf8"));
const steps = Object.keys(core.color.brand.primary);
for (const slot of ["complementary", "muted", "flipped", "zany"])
  core.color.brand[slot] = Object.fromEntries(steps.map((s) => [s, { $value: "#FF00FF", $type: "color", $description: "TODO-TROY" }]));
core.font.family.display.$value = "Inter";
core.font.family.body.$value = "Inter";
fs.writeFileSync(f, JSON.stringify(core, null, 2) + "\n");
'
```

- [ ] **Step 5: Verify**

Run: `pnpm typecheck && pnpm test && git diff --stat -- seed`
Expected: all tests pass; only `core.json`, `light.json` and `dark.json` differ from the copy.

- [ ] **Step 6: Commit**

```bash
git add seed tests && git commit -m "feat: seed tokens with primary slot, placeholders and font defaults"
```

---

### Task 4: CI and commands

**Files:**
- Create: `.github/workflows/ci.yml`
- Modify: `CLAUDE.md` (the `## Commands` section only)

**Interfaces:**
- Consumes: `pnpm typecheck`, `pnpm test`, `pnpm build` (Task 1).

- [ ] **Step 1: Write `.github/workflows/ci.yml`**

```yaml
name: CI
on: pull_request
permissions:
  contents: read
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: pnpm/action-setup@v6 # version comes from packageManager
      - uses: actions/setup-node@v7
        with:
          node-version: 24
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm typecheck
      - run: pnpm test
      - run: pnpm build
```

- [ ] **Step 2: Replace the placeholder line under `## Commands` in `CLAUDE.md`**

```markdown
- Install: `pnpm install`
- Test: `pnpm test` (one file: `pnpm test tests/seed.test.ts`)
- Type check: `pnpm typecheck`
- Build: `pnpm build` (writes `dist/code.js` and `dist/ui.html`)
- Load in Figma: run `pnpm build`, then in the Figma desktop app open a design
  file and choose Plugins → Development → Import plugin from manifest…, and
  pick this repo's `manifest.json`. Import once; after later builds, just run
  the plugin again.
```

- [ ] **Step 3: Run what CI runs**

Run: `rm -rf node_modules dist && pnpm install --frozen-lockfile && pnpm typecheck && pnpm test && pnpm build`
Expected: every command exits 0.

- [ ] **Step 4: Commit**

```bash
git add .github CLAUDE.md && git commit -m "ci: run checks on pull requests and document commands"
```

- [ ] **Step 5: Troy checks the plugin in Figma**

Import this worktree's `manifest.json` using the steps above and run the plugin.
Expected: a panel with a `TODO-TROY` heading and nothing else. Menu wording should match Step 2; correct `CLAUDE.md` if not.

- [ ] **Step 6: Open the pull request once Troy agrees**

Use superpowers:finishing-a-development-branch.
Expected: the CI `check` job passes on the pull request.

## Not in this plan

- `docs/notes/2026-12-19-default-ramp-vs-seed.md` records a conflict Troy needs to settle before step 1.
- Settings, generator, sync and panel work (steps 1–4).
