# Step 5: Relinking Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Pasted frames follow this file's variables and text styles after one preview and one press.

**Architecture:** `src/relink/links.ts` finds every link on a layer, each with a function that moves it. `src/relink/relink.ts` matches links to this file and returns a plan plus the moves, so the preview and the press share one scan. The panel gets a second tab with its own session.

**Tech Stack:** As before. No new dependencies.

**Spec:** [design](../specs/2026-12-19-bigsis-figma-plugin-design.md), section 7.

**Tested in Figma first (Troy, 2026-12-19):** on a pasted frame of 163 layers, all 601 variable links could be read. 596 matched by name; the 5 others were `viewport/*`. All 74 text styles matched. Moving a fill, a spacing value and a text style worked.

## Global Constraints

- Nothing changes before the press. If the layers changed since the preview, a new preview comes back instead.
- Variables, styles and collections are never created, changed or deleted.
- One press is one undo step. A layer that fails is named and the rest go through.
- Panel text without words in the spec starts `TODO-TROY`.

## Decisions

- **A style owns its properties.** Where a layer has a colour or text style, the variables behind that style are the style's, not the layer's. Touching them would detach the style, so only the style itself is relinked.
- **Colour, effect and grid styles** from another file are listed as having no match, since Big Sis has none.
- **Modes are added, not swapped.** A frame set to the old file's Dark also gets this file's Dark. The old setting stays, because component copies and unmatched links inside still follow it. A frame that already has a mode of this file keeps it.
- **Bold or italic words inside a text style** are put back after the style moves.
- **Component copies** are listed when they hold links to another file that relinking their main component won't fix.
- **Selection changes** refresh the preview, only while the tab is open.

## Review Focus

- A layer with a colour style from another file keeps it.
- Text with several styles or colours moves each part.
- A copy inside a Dark frame still looks dark after relinking.
- The same press twice: the second finds nothing to move.
- A file where Apply was never pressed.

## Tasks

### Task 1: Find, match and move

**Files:** create `src/relink/{names,links,relink}.ts`, `tests/support/fake-page.ts`; test `tests/relink/relink.test.ts`

**Produces:** `namesHere(name): string[]`; `scan(port: RelinkPort): Promise<{ plan: RelinkPlan; fingerprint: string; move: () => Promise<{ moved: number; failures: { layer; message }[] }> }>`

- [ ] Tests for each rule in spec section 7, red then green, commit.

### Task 2: Controller and panel

**Files:** modify `src/plugin/{messages,controller}.ts`, `src/code.ts`, `src/ui/{main,view,copy}.ts`, `styles.css`; create `src/ui/relink-session.ts`, `src/ui/sections/relink.ts`; test `tests/plugin/relink.test.ts`

- [ ] Tests: opening the tab scans; selection changes rescan only while open; a changed page brings a new preview and moves nothing; one undo step; errors stay on this tab.
- [ ] Screenshots in light and dark, commit.
