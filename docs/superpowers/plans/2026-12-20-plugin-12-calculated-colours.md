# Step 12: Calculated Brand Colours Plan

**Goal:** Complementary, muted, flipped and zany follow the brand colour until the designer sets them.

**Spec:** [calculated brand colours](../specs/2026-12-20-calculated-brand-colours-design.md), approved 2026-12-20.

**Architecture:** `src/generator/brand-colours.ts` holds the recipes: `calculateSlots(brandColour): Record<OtherSlot, string>`. `slotColours` in the settings holds only colours set by hand; a missing slot is automatic. `generate` returns the five colours in use as `brandColours`, so the panel shows them without calculating anything.

## Review Focus

- Black, white and greys give valid colours.
- A file saved by the last version, with and without its own slot colours.
- An invalid brand colour while the slots are automatic.
- Making a slot automatic again after a bad hex was typed in it.
- Red and blue brands, where a simple zany rule repeats complementary.

## Tasks

### Task 1: Recipes

- [x] Tests with the hexes from the design's comparison for purple, blue and red; contrast over a grid of brand colours; greys. Red, then `brand-colours.ts`.

### Task 2: Settings, seed and saved files

- [x] Tests: an automatic slot follows the brand; one set by hand stays; old defaults in a version 1 file become automatic, others are kept. Red, then settings, generator, seed ramps and storage.

### Task 3: Panel

- [x] Show the calculated colour, and a control to go back to automatic. Render the built panel to check.
- [x] Update the plugin design, section 3 and the settings table.
