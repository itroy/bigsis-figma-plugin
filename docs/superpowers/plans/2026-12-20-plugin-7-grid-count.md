# Step 7: Rename `grid/columns` to `grid/count` Plan

**Goal:** The variable uses Figma's own label, and grids already linked to it stay linked.

**Spec:** [design](../specs/2026-12-19-bigsis-figma-plugin-design.md), sections 2 and 7. Item 1 in [the testing notes](../../notes/2026-12-20-figma-testing-next-items.md).

**Approach:** The seed token is renamed. `readFileState` lists a variable under its current name even when the file still has the earlier one, so planning, aliases and relinking need no special cases. Apply then sets the new name on the same variable.

## Tasks

- [x] Tests: renamed in place with the same ID; both names present leaves the earlier one flagged; the same name in another collection is untouched; a rename counts as one change. Red, then green.
- [x] Test: relinking a pasted `grid/columns` finds `grid/count`.
- [x] Show the rename in the change preview as `grid/columns → grid/count`.
- [x] Update the spec.
