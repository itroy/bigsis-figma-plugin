# Step 9: Brand Colour Pickers Plan

**Goal:** Pickers for complementary, muted, flipped and zany after the brand colour, each with semantic colours under `brand/`.

**Spec:** [design](../specs/2026-12-19-bigsis-figma-plugin-design.md), section 3. Item 3 in [the testing notes](../../notes/2026-12-20-figma-testing-next-items.md).

**Approach:** A new `slotColours` setting sits beside `brandColour`, so settings already saved in a file still load. Every ramp is built against the seeded primary ramp, which reproduces all five seeded ramps exactly. The semantic colours mirror primary's.

## Tasks

- [x] Tests: each slot colour changes only its own 11 steps; a bad one is named; earlier saved settings load. Red, then the setting and generator.
- [x] Tests: every slot has primary's semantic colours in Light and Dark, and text on them passes AA at the defaults. Red, then the seed.
- [x] One shared colour field in the panel, used five times. Checked by rendering the built panel.
- [x] Update the spec.

**Not in this step:** choosing the shade used for primary.
