# Step 13: Panel Views Plan

**Goal:** Four changes to the panel from Troy's marked-up screenshot, 2026-12-30.

**Spec:** [design](../specs/2026-12-19-bigsis-figma-plugin-design.md), "What the panel shows".

**Approach:** The selected colour scale and the grid colour are `look` in the panel's session. They aren't settings: they are never sent to the plugin, saved in the file or counted as a change.

## Tasks

- [x] Tests: `look` survives edits, bad input and Apply, and sends nothing; ramps and spacing steps read from the generator's output. Red, then the session and `src/ui/tokens.ts`.
- [x] Header: black text on white, in place of the brand colour.
- [x] The colour scale follows the brand colour row in use, and its swatch is ringed.
- [x] The scale as separate swatches with the numbers below (option A of three shown to Troy).
- [x] Spacing variables listed under the baseline unit, with `space/6`, one baseline unit, in bold.
- [x] Grid colour: any of the five brand colours, for the panel's grid drawings only.
- [x] Checked by rendering the built panel.
