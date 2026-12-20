# Step 8: Display Sizes Plan

**Goal:** Sizes `7xl` to `12xl`, and text styles Display/XL to Display/6XL that use them.

**Spec:** [design](../specs/2026-12-19-bigsis-figma-plugin-design.md), sections 4 and 5. Item 2 in [the testing notes](../../notes/2026-12-20-figma-testing-next-items.md).

**Approach:** The values go in the seed at baseline 24, and the existing baseline scaling does the rest. Tests hold the rule, so a wrong value typed into the seed fails.

## Tasks

- [x] Tests: each size is 1.25 times the one before, line heights are size × 1.15 rounded up to whole units, and line height plus space-after is whole units at all six baselines. Red, then add to the seed.
- [x] Test: Display/XL to 6XL match Display except for size and line height. Red, then add the styles.
- [x] Update the spec.
