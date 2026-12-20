# Step 11: Rename Display to Display/LG Plan

**Goal:** The whole Display family sits in one folder, in order from LG to 6XL, and text using `Display` stays linked.

**Spec:** [design](../specs/2026-12-19-bigsis-figma-plugin-design.md), sections 2, 5 and 7.

**Approach:** As for `grid/count`: `readStyles` lists a style under its current name even when the file has the earlier one, and Apply sets the new name on the same style. Relinking reads styles the same way.

## Tasks

- [x] Tests: renamed in place with the same ID and first in its folder; a separate `Display` beside `Display/LG` is left alone; a style whose font is missing isn't renamed yet. Red, then green.
- [x] Test: relinking matches whichever file still has the earlier name.
- [x] Show the rename in the change preview, and update the spec.
