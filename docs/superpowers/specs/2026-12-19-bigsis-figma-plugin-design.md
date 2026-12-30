# BIGSIS Figma Plugin — Design

**Date:** 2026-12-19
**Status:** Approved, ready for planning
**Owner:** Troy
**Repo:** `bigsis-figma-plugin` (separate from the `bigsis` monorepo)

## Intent

As a designer, I want to use Big Sis as the design base in a Figma file. I pick
a few key settings in a plugin panel inside Figma, and the plugin creates every
Big Sis variable and text style for me. If I change my mind later (brand
colour, baseline unit, a font, a viewport size), I reopen the panel, change the
setting, and the plugin updates what's already in the file without breaking
anything I've designed.

## Goals

- One panel, inside Figma, that sets up Big Sis in any file.
- Every setting has a default, so "apply with defaults" gives a working system
  in one click.
- Re-applying updates the file in place. Designs that use the variables and
  text styles keep working.
- The repo stands on its own: it holds its own generator and its own token
  source, and doesn't depend on the `bigsis` monorepo.

## Non-goals (version 1)

- Syncing with the `bigsis` monorepo, in either direction. (Noted for later:
  exporting settings so the two can be brought back into line.)
- Choosing a type-scale method (hand-typed, even steps, ratio, curves).
- Photo-based colour extraction.
- Customising highlights.
- Type sizes that change per breakpoint.
- The 5px baseline option.
- Shadows. The seed's elevation tokens stay in the generator's output, but the
  plugin doesn't create anything in Figma for them.

## Anti-goals

- No third-party Figma plugins and no Figma Variables REST API (Representational
  State Transfer Application Programming Interface). Everything uses the Figma
  Plugin API, which runs inside the Figma file.
- No local server.
- Never delete and recreate a variable or style to update it. Figma links
  designs to each variable's internal ID, so recreating breaks those links.
- Never delete anything silently.

## Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| A. Standalone repo with its own generator, seeded from the archived generator's token source | Self-contained, no server, no dependency on the monorepo; the two can drift until a sync exists | **Chosen** |
| B. Plugin inside the `bigsis` monorepo, importing `packages/tokens` | One implementation, but tied to the monorepo's phase 4a timeline | Rejected for now |
| C. Plugin calls a local `serve.py` route | Needs a local server and a repo on the designer's machine | Rejected |

## Seed data

The token source is copied once, at setup, from the archived public repo
`itroy/figma-tokens-generator`: `core.json`, `semantic/light.json`,
`semantic/dark.json`, `component.json`, `grid/*.json` and `color.js`. From then
on it belongs to this repo.

Changes applied while seeding:

- `color.brand.hero` is renamed `color.brand.primary`, and semantic references
  follow.
- The `primary` ramp is rebuilt from Troy's brand colour, and slots
  `complementary`, `muted`, `flipped` and `zany` are added. Each ramp is
  `buildRamp`'s output for one chosen colour (decided 2026-12-19):

  | Slot | Colour | Step it sits at |
  |---|---|---|
  | `primary` | `#9D48C3` | 500 |
  | `complementary` | `#E5C726` | 200 |
  | `muted` | `#846A92` | 500 |
  | `flipped` | `#62B73C` | 400 |
  | `zany` | `#C0E526` | 200 |
- Font family defaults become Inter (display), Inter (body) and JetBrains Mono
  (mono).

The older `itroy/figma-tokens-plugin` repo can be read for
Figma Plugin API patterns, but nothing is copied from it without review.

## Panel settings

| Setting | Choices | Default |
|---|---|---|
| Brand colour (`primary` slot) | Hex value | `#9D48C3` (the seeded `primary` ramp's anchor, step 500) |
| Complementary, Muted, Flipped, Zany | Automatic, or a hex value each | Automatic: `#E5C726`, `#846A92`, `#62B73C`, `#C0E526` for the default brand colour |
| Baseline unit | 12, 18, 24, 30, 36, 48 | 24 |
| Display font | Any font available in Figma | Inter |
| Body font | Any font available in Figma | Inter |
| Mono font | Any font available in Figma | JetBrains Mono |
| Mobile viewport | Named phone presets, or custom width | 412 |
| Tablet viewport | Named tablet presets, or custom width | 768 |
| Desktop viewport | Named desktop presets, or custom width | 1440 |
| Wide viewport | Named widescreen presets, or custom width | 1920 |

Font defaults are provisional. Troy will revisit them.

### What the panel shows

Decided by Troy 2026-12-30:

- The header is black text on white (Figma's own colours, so it reverses in the
  dark theme), with a colour scale under it: a swatch for each step with its
  number below, and a ring on the step that holds the chosen colour. The scale belongs to
  whichever of the five brand colours is selected, starting with the brand colour.
- The spacing variables are listed under the baseline unit and follow it.
  `space/0` and `space/px` are left out, because they never change.
- The grid drawings use one of the five brand colours, starting with the brand
  colour. This changes only the panel: nothing is written to Figma, and the
  choice isn't saved.

## Decisions

### 1. Architecture

```
Panel settings
   ↓
generate(settings)  ← pure function in this repo, no file access
   ↓
Token set (primitives, semantic Light/Dark, component, grid modes, text styles)
   ↓
Change preview: "142 values change, 3 new, 2 no longer used"
   ↓
Apply: create or update variables and text styles by name
   ↓
Settings saved inside the Figma file (plugin data on the document)
```

- The generator is a pure function: settings in, token set out. The seed JSON is
  bundled into the plugin.
- Settings are stored on the document with the Plugin API's plugin data, so the
  panel reopens showing the file's current choices. Each file keeps its own
  settings.

### 2. Updating the file (sync rules)

- Collections: **Primitives**, **Semantic** (Light/Dark modes), **Component**,
  **Grid** (Mobile/Tablet/Desktop/Wide modes).
- A variable is matched by collection name + variable name. If it exists, its
  values are updated. If it doesn't, it's created.
- When Big Sis renames one of its own variables or text styles, the one in the file is renamed
  in place, so its ID and every link to it survive. The preview shows the
  rename. If the file holds both names, the earlier one is flagged as no longer
  used. So far: `grid/columns` became `grid/count`, Figma's own label
  (decided 2026-12-20).
- Collections and modes are also matched by name, then created if missing.
- Aliases (one variable pointing at another) are written as aliases, not as
  copied values, so changes flow through.
- Variable scoping comes from the generator output, never set by hand.
- Primitive colours have no scopes, so Figma's colour pickers only offer
  semantic and component colours (decided 2026-12-20). Other primitives, such as
  spacing and radius, stay pickable.
- Variables in a Big Sis collection that the generator no longer produces are
  **flagged** in the panel, not deleted.
- Nothing is written until the designer has seen the change preview and pressed
  Apply.

### 3. Brand colour

- Token path: `color/brand/{slot}/{step}`, steps 50–950.
- Slots: `primary`, `complementary`, `muted`, `flipped`, `zany`. The last four
  are calculated from the brand colour until set by hand (decided 2026-12-20).
  See [calculated brand colours](2026-12-20-calculated-brand-colours-design.md).
- Every slot has its own picker, the other four after `primary` (decided
  2026-12-20).
- Every slot has the same semantic colours: `brand/{slot}/surface`, `fill` and
  `fg`, plus `fg/on-brand-{slot}`, at the same steps as `primary`.
- Each ramp is built from its chosen hex with the seeded `color.js`
  `buildRamp(seedHex, referenceRamp)`. The reference is always the seeded
  `primary` ramp, which keeps each step's lightness so contrast holds.

### 4. Baseline unit and what scales with it

- Micro unit = baseline ÷ 6 (whole for every option: 2, 3, 4, 5, 6, 8).
- Spacing: `space.N` = N × micro unit (matches the seed, where `space.6` = 24 at
  baseline 24).
- Values that scale by baseline ÷ 24: font sizes, line heights, space-after,
  rhythm steps, icon and control sizes, and anything that aliases spacing.
- Below `6xl`, line heights and space-after are all multiples of 4 at baseline
  24, so they scale to whole pixels at every option.
- Font sizes are rounded to the nearest whole pixel. This is the single declared
  rounding rule for scale values, and the panel shows it.
- Display sizes `7xl` to `12xl` continue from `6xl` (decided 2026-12-20). Each
  is 1.25 times the one before, rounded to a whole pixel.
- All display text shares one line height, 95% (`font.lineHeight.display`,
  decided 2026-12-20). It sits on the text styles as a percentage, because Figma
  reads a variable bound to line height as pixels. So it is exact at every
  baseline, and lines of display text don't follow the baseline grid.
  `font/lineHeight/6xl` is no longer used. Space-after makes up the difference
  to the next whole baseline unit. At baseline 24:

  | Size | 6xl | 7xl | 8xl | 9xl | 10xl | 11xl | 12xl |
  |---|---|---|---|---|---|---|---|
  | Font size | 60 | 75 | 94 | 117 | 146 | 183 | 229 |
  | Space-after | 15 | 0.75 | 6.7 | 8.85 | 5.3 | 18.15 | 22.45 |

- Rhythm fractions (`half`, `third`, `quarter`, `eighth`) and `space.half` keep
  exact decimal values when they don't come out whole (for example, `eighth` =
  2.25 at baseline 18). Tested in the same pass as half-pixel margins.
- Fixed (do not scale): radius, border width, opacity, duration, easing, letter
  spacing (already percentages), container and panel sizes, `space.px`, the
  `breakpoint.*` tokens.

### 5. Fonts and text styles

- Three font settings feed `font/family/display`, `font/family/body` and
  `font/family/mono`.
- The font list comes from the fonts available in Figma.
- Text styles (Display/LG, Heading/XL … Code) are created or updated by name. Their
  font family, weight, size, line height and letter spacing are **bound to the
  variables** where Figma allows it, so later variable changes flow into the
  styles.
- `Display/XL` to `Display/6XL` use sizes `7xl` to `12xl`, with the font,
  weight and letter spacing of `Display/LG`, which uses `6xl`.
- `Display` became `Display/LG` (decided 2026-12-20), so the whole family sits in
  one folder. It is renamed in place, like a variable, and relinking matches the
  earlier name.
- Styles are listed in Figma in the spec's order within each folder (decided
  2026-12-20). The preview shows when a folder will be put in order. A
  designer's own styles are never moved.
- Fonts must be loaded before a text style can change. If a chosen family lacks
  a weight a style needs (for example, no "Semi Bold"), the panel names the style
  and weight. That style is left unchanged and nothing else is blocked.

### 6. Viewports and the grid

- Mode names: **Mobile, Tablet, Desktop, Wide**.
- Columns: 4, 8, 12, 12.
- Margins and gutters come from the spacing scale, so they scale with the
  baseline unit:

  | Mode | Margin | Gutter |
  |---|---|---|
  | Mobile | `space.4` | `space.4` |
  | Tablet | `space.8` | `space.6` |
  | Desktop | `space.24` | `space.6` |
  | Wide | `space.24` | `space.6` |

- Each mode offers a default, a named preset list, and a custom width.
- Preset lists live in the plugin, because Figma doesn't expose its own frame
  presets to plugins. Candidate entries (widths checked against each maker's
  published specs during the build, then approved by Troy before they ship):
  - Mobile: iPhone 17, iPhone 17 Pro, iPhone Air, iPhone 17 Pro Max, Samsung
    Galaxy S26, S26+, S26 Ultra, Google Pixel 10, plus the default 412
  - Tablet: iPad mini, iPad, iPad Air 11", iPad Pro 13", Samsung Galaxy Tab S10,
    plus the default 768
  - Desktop: 1280, 1366, 1440 (default), 1512 (MacBook Pro 14"), 1728 (MacBook
    Pro 16")
  - Wide: 1920 (default, Full HD), 2560 (QHD), 3440 (ultrawide)
- **Leftover pixels go into the margins:**

  ```
  available    = viewport − 2 × margin − (columns − 1) × gutter
  column       = floor(available ÷ columns)
  used         = columns × column + (columns − 1) × gutter
  margin (out) = (viewport − used) ÷ 2        ← may be a half pixel
  span(n)      = n × column + (n − 1) × gutter, n clamped to columns
  ```

  Worked examples, Mobile mode at baseline 24 (margin 16, gutter 16):

  | Viewport | Available | Column | Used | Margin each side |
  |---|---|---|---|---|
  | 412 | 332 | 83 | 380 | 16 |
  | 440 | 360 | 90 | 408 | 16 |
  | 393 | 313 | 78 (78.25 floored) | 360 | 16.5 |

- Margins only grow, by less than one pixel per column, never below the spacing
  value. No minimum-margin check is needed.
- Half-pixel margins are allowed. **To test once built:** check how they look in
  real frames and change the rule if they don't look right.
- Span widths are exact whole numbers, so they are never rounded one by one.
- Fraction spans that don't fit a mode (thirds and sixths on Mobile and Tablet)
  fall back to full width, and the panel shows the fallback.
- The panel shows the resulting column width and margin for each mode.

### 7. Relinking pasted frames

**Status:** approved 2026-12-19. The test at the end of this section comes first.

Figma links a layer to a variable by a hidden ID, not by name. A frame pasted
from another file stays linked to that file's variables, even when this file has
variables with the same names. Relinking moves those links to this file's own
variables and text styles.

**What it looks at:** the selected layers and everything inside them, or the
whole current page when nothing is selected. Hidden and locked layers count.

**What it relinks:**

- Variables on any property that can hold one: fills, strokes, effects, size,
  spacing, radius, border width, opacity, layout grids and text.
- Text styles, including those on part of a text layer.
- Modes set on a frame, such as Dark, matched by collection and mode name. The
  old file's setting stays too, since component copies inside may follow it. A
  layer selected inside a Dark frame gets Dark itself, so it looks the same.

**How a match is made:** same collection name, same variable name, same type.
Text styles match by name. If there is no match, earlier names are tried:

| Earlier name | Name here |
|---|---|
| `color/brand/hero/{step}` | `color/brand/primary/{step}` |
| `color/brand/{step}` | `color/brand/primary/{step}` |
| `brand/hero/{part}` | `brand/primary/{part}` |
| `fg/on-brand-hero` | `fg/on-brand-primary` |
| `grid/columns` | `grid/count` |
| `Display` (text style) | `Display/LG` |

Checked against all 22 versions of the earlier generator's
`figma-variables.json`: with these, every name matches except
`viewport/mobile`, `tablet`, `desktop` and `wide`, which existed in one version.
Their values are now modes of `grid/viewport`, so they have no single match.

**What is left alone, and listed:**

- Links with no match, with the variable's name.
- Copies of components (instances). Changing one would add overrides to that
  copy. If its main component is in the selection, that is relinked and the copy
  follows. Such a copy is only given the modes it already had, or it would fall
  back to Light.
- Variables in places a plugin can't change, such as shader settings.
- The earlier generator's `Elevation/…` effect styles, since shadows are out of
  version 1.

**Rules:**

- Nothing changes until the designer has seen how many links will move, and
  which have no match, and has pressed the button. If the layers changed since,
  a new preview comes back instead.
- One press is one undo step.
- A layer that can't be changed, for example because its font isn't installed,
  is named, and the rest go through.
- It never creates, changes or deletes a variable or style. If this file has no
  Big Sis variables yet, the panel says to apply the settings first.

**Tested in real Figma, 2026-12-19, and it can:** whether a plugin can read the name and
collection of a variable from the other file after pasting. Matching depends on
it, and it can't be tested outside Figma.

## Left to the builder

- Plugin UI technology (plain TypeScript, Preact or similar), as long as it
  builds into Figma's `ui.html` and `code.js`.
- Bundler and test framework. Each new dependency is proposed to Troy first,
  with what it's for and the alternative.
- Exact layout of the panel, within the settings and preview described here.

## Open items for Troy

- Approve the preset list and widths once they've been checked.
- All user-facing copy (panel labels, messages, README). Builders use
  `TODO-TROY` placeholders.

## Build order

Six plans, one branch each, each merged before the next starts:

0. **Repo setup** — tooling, plugin manifest, seed data, CI (continuous
   integration) running tests and build.
1. **Generator** — settings-driven pure `generate(settings)`, baseline scaling,
   brand ramp, grid maths.
2. **Sync engine** — create-or-update by name, aliases, scoping, flags for
   unused variables, change summary.
3. **Panel** — settings UI, defaults, saved settings, change preview, Apply.
4. **Fonts, text styles and presets** — font list, family variables, bound text
   styles, missing-weight warnings, viewport preset lists.
5. **Relinking** — move pasted frames from another file's variables and text
   styles to this file's, with a preview.
