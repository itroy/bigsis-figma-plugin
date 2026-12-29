# Plugin Step 3: Panel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A panel where a designer changes settings, sees live what they do and what would change in the file, and presses Apply.

**Architecture:** Three parts. The **controller** runs in Figma's main thread: it loads and saves settings, plans and applies. The **session** runs in the panel and holds its state with no DOM, so it can be tested against the real controller and the fake Figma API. The **view** is plain TypeScript and DOM. The generator also runs in the panel, so the ramp, type and grid update as you type.

**Tech Stack:** TypeScript 7, esbuild, Vitest. No new dependencies; no UI framework.

**Spec:** `docs/superpowers/specs/2026-12-19-bigsis-figma-plugin-design.md`

## Global Constraints

- Nothing is written until the designer has seen the change preview and pressed Apply.
- Viewports take a custom width and fonts are text fields; presets and the font picker come in step 4.
- Per mode, show column width, margin and any fraction that falls back to full width.
- Show variables that are no longer produced; never delete them.
- Show the font size rounding rule (spec section 4).
- Troy writes all copy. Labels use the words already in his spec. Anything the spec has no words for is a visible `TODO-TROY` placeholder. All of it lives in `src/ui/copy.ts`.

## Decisions

| Question | Decision | Why |
|---|---|---|
| Where settings are saved | Shared plugin data on the document, namespace `bigsis` | Private plugin data is tied to the plugin's ID. We have none yet, and getting one would orphan saved settings. The settings aren't secret |
| When is the preview made? | Shortly after every change | Apply is only ever enabled for a preview on screen |
| The file changes between preview and Apply | Apply plans again; if the plan differs, nothing is written and the new preview is shown | Keeps "seen before written" true with several people in a file |
| Saved settings that are broken or partial | Each bad part goes back to its default | One bad field shouldn't lose the rest |
| Undo | Each Apply is one undo step | `figma.commitUndo()` |
| Theme | Figma's own colour variables | The panel follows light and dark |

Step 1 follow-ups done here: named errors for missing settings, a `minimum` on the too-narrow error, read-only default settings. From step 0: the `<!--` escape and the Vitest config warning.

## Review Focus

1. Typing fast: an old preview never overwrites a newer one or enables Apply for settings it wasn't made from. (Task 2)
2. Invalid input (half-typed hex, empty or too-narrow width): the field says so, Apply is off, and the rest of the panel stays as it was. (Task 2)
3. Corrupt or partial saved settings: the panel still opens. (Task 1)
4. The file changes between preview and Apply. (Task 1)
5. Saving or planning throws: the panel shows it and stays usable. (Task 1)

## Interfaces

```ts
// src/plugin/messages.ts
export type ToPlugin =
  | { type: "ready" }
  | { type: "preview"; id: number; settings: Settings }
  | { type: "apply"; id: number };               // the preview being applied
export type ToPanel =
  | { type: "init"; settings: Settings }
  | { type: "preview"; id: number; plan: SyncPlan }
  | { type: "applied"; id: number; plan: SyncPlan; skippedModes: …; failures: … }
  | { type: "error"; message: string };
// src/plugin/controller.ts
export function createController(host: Host): { receive(message: ToPlugin): Promise<void> };
// src/ui/session.ts
export function createSession(post: (m: ToPlugin) => void, onChange: () => void): Session;
```

## Tasks

### Task 1: Settings hardening, storage and controller

**Files:** Modify `src/generator/settings.ts`, `grid.ts`; create `src/plugin/{messages,storage,controller}.ts`; modify `src/code.ts`; tests `tests/plugin/{storage,controller}.test.ts`

- [ ] Failing tests for the follow-ups, storage round trip, partial and corrupt saves, preview writes nothing, apply saves settings, apply without a matching preview does nothing, a changed file gives a new preview instead of a write, and thrown errors reach the panel.
- [ ] Implement, verify, commit.

### Task 2: Panel session

**Files:** Create `src/ui/session.ts`; test `tests/ui/session.test.ts`, wired to the real controller and `FakeVariables`

- [ ] Failing tests: opens with saved settings and a preview; edits debounce to one preview; old previews are ignored; invalid input blocks Apply and keeps the last good output; apply ends with an empty plan.
- [ ] Implement, verify, commit.

### Task 3: View, styles and build

**Files:** Create `src/ui/{copy,dom,view}.ts`, `src/ui/styles.css`; modify `src/ui/main.ts`, `src/ui/index.html`, `scripts/build.mts`, `tests/build.test.ts`; rename `vitest.config.ts` to `.mts`

- [ ] Failing build tests: styles are inlined, nothing external loads, `<!--` and `<script` in panel code stay safe.
- [ ] Implement. Check in headless Chrome with the real bundle in an iframe, the real controller and the fake Figma API, in light and dark: first open, after edits, invalid input, the change list, after Apply, and a mode-limited file.
- [ ] Verify, commit.
