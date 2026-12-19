# BIGSIS Figma Plugin — Claude Code Prompts

Spec: `docs/superpowers/specs/2026-12-19-bigsis-figma-plugin-design.md`

## Before Prompt 0

1. Create an empty GitHub repo named `bigsis-figma-plugin`.
2. Clone it locally and open it in VS Code.
3. Copy in these files from this pack:
   - `CLAUDE.md`
   - `docs/superpowers/specs/2026-12-19-bigsis-figma-plugin-design.md`
   - `docs/superpowers/prompts/2026-12-19-bigsis-figma-plugin-prompts.md`
4. Commit them straight to `main` as the starting commit. This is the only
   commit made outside a pull request.

Then run the prompts below one at a time, in order, with the superpowers plugin
installed. Each prompt makes one plan on one branch. Merge each branch before
starting the next.

Each prompt stops twice for you: once to review the plan, once at the end of the
branch.

---

## Prompt 0 — Repo setup

```
Read CLAUDE.md and docs/superpowers/specs/2026-12-19-bigsis-figma-plugin-design.md.
The design is approved; do not brainstorm or change it.

Scope for this plan: Build order step 0 only, "Repo setup".
- Figma plugin scaffold in TypeScript: manifest, code entry, UI entry, a build
  that produces Figma's code.js and ui.html. The plugin opens an empty panel
  with a TODO-TROY heading and nothing else.
- Propose the bundler and test framework, with the alternative for each, and
  wait for my approval before adding them.
- Seed data per the spec's "Seed data" section: copy core.json,
  semantic/light.json, semantic/dark.json, component.json, grid/*.json and
  color.js from the public archived repo itroy/figma-tokens-generator into a
  seed/ folder. Apply the three seeding changes: hero → primary (with semantic
  references), four placeholder slots marked TODO-TROY, font family defaults.
  Add a test that the seed parses, every alias resolves, and no reference to
  brand.hero remains.
- CI on GitHub Actions running tests and build on every pull request.
- Fill in the Commands section of CLAUDE.md, including how to load the plugin
  in Figma from the build output.

Use superpowers:using-git-worktrees on branch setup/repo.
Then use superpowers:writing-plans. Save the plan to
docs/superpowers/plans/2026-12-19-plugin-0-setup.md and stop for my review
before implementing. I'll choose the execution method then.
```

---

## Prompt 1 — Generator

```
Read CLAUDE.md, the spec, and the merged plan
docs/superpowers/plans/2026-12-19-plugin-0-setup.md.
The design is approved; do not brainstorm or change it.

Scope for this plan: Build order step 1 only, "Generator".
- A pure generate(settings) returning the full token set: primitives, semantic
  Light/Dark, component, grid modes, and text style definitions. No file access,
  no Figma API.
- A Settings type and DEFAULT_SETTINGS exactly as the spec's "Panel settings"
  table says. Baseline options 12, 18, 24, 30, 36, 48.
- At default settings, the output must match the seed values exactly. Add that
  as a test.
- Primary ramp from the settings hex via the seed's color.js buildRamp.
- Baseline scaling exactly as spec section 4, with the rounding rules in one
  module.
- Grid maths exactly as spec section 6, with the worked-example table as tests,
  plus a half-pixel case and the fraction-span fallbacks reported in the output.
- Errors name the setting or token that caused them.

Out of scope: anything that touches the Figma API.

Use superpowers:using-git-worktrees on branch feature/generator.
Then use superpowers:writing-plans. Save the plan to
docs/superpowers/plans/2026-12-19-plugin-1-generator.md and stop for my review
before implementing.
```

---

## Prompt 2 — Sync engine

```
Read CLAUDE.md, the spec, and the merged plans 0 and 1 in docs/superpowers/plans/.
The design is approved; do not brainstorm or change it.

Scope for this plan: Build order step 2 only, "Sync engine".
- Sync per spec section 2: match collections, modes and variables by name;
  create or update, never delete and recreate; write aliases as aliases; apply
  scoping from the generator output.
- A plan-then-apply split: one function returns the change summary (changed,
  new, no longer used) without writing; a second applies it.
- Test against a fake of the Figma variables API, including: re-applying the
  same settings makes no changes; a variable's ID survives a value change;
  variables no longer produced are reported and kept.

Out of scope: panel UI, fonts, text styles, presets.

Use superpowers:using-git-worktrees on branch feature/sync.
Then use superpowers:writing-plans. Save the plan to
docs/superpowers/plans/2026-12-19-plugin-2-sync.md and stop for my review
before implementing.
```

---

## Prompt 3 — Panel

```
Read CLAUDE.md, the spec, and the merged plans 0–2 in docs/superpowers/plans/.
The design is approved; do not brainstorm or change it.

Scope for this plan: Build order step 3 only, "Panel".
- Panel with the settings from the spec's "Panel settings" table, all starting
  at their defaults. Viewports take a custom width for now; presets come in
  plan 4. Fonts are plain text fields for now; the picker comes in plan 4.
- Settings saved to and read from the document's plugin data, so reopening the
  panel shows the file's current choices.
- Change preview from the sync engine's summary, then Apply.
- Per mode, show the resulting column width and margin, and any fraction spans
  that fall back to full width.
- Show variables that are no longer produced; never delete them.
- All labels and messages are TODO-TROY placeholders.

Out of scope: font picker, text styles, preset lists.

Use superpowers:using-git-worktrees on branch feature/panel.
Then use superpowers:writing-plans. Save the plan to
docs/superpowers/plans/2026-12-19-plugin-3-panel.md and stop for my review
before implementing.
```

---

## Prompt 4 — Fonts, text styles and presets

```
Read CLAUDE.md, the spec, and the merged plans 0–3 in docs/superpowers/plans/.
The design is approved; do not brainstorm or change it.

Scope for this plan: Build order step 4 only, "Fonts, text styles and presets".
- Font pickers for display, body and mono from the fonts available in Figma.
- Text styles created or updated by name, with properties bound to variables
  where Figma allows it (spec section 5). Missing weights are reported per style
  and that style is left unchanged; nothing else is blocked.
- Viewport preset lists per spec section 6. Check every width against the
  maker's published specs and list your sources in the plan. I approve the list
  before it ships.

Use superpowers:using-git-worktrees on branch feature/fonts-presets.
Then use superpowers:writing-plans. Save the plan to
docs/superpowers/plans/2026-12-19-plugin-4-fonts-presets.md and stop for my
review before implementing.
```

---

## After plan 4 merges

- Test half-pixel margins in real frames (for example, 393 wide in Mobile mode)
  and change the rule if they don't look right.
- Test rhythm fractions at baseline 18 and 30.
