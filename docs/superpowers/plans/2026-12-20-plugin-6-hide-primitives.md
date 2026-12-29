# Step 6: Hide Primitive Colours Plan

**Goal:** Figma's colour pickers offer semantic and component colours, never primitives.

**Spec:** [design](../specs/2026-12-19-bigsis-figma-plugin-design.md), section 2. Item 4 in [the testing notes](../../notes/2026-12-20-figma-testing-next-items.md).

**Approach:** `scopesFor` returns no scopes for a primitive colour. Figma then leaves it out of every picker; aliases and existing links keep working. Number and font primitives keep their scopes, since they are picked directly.

## Tasks

- [x] Test: a primitive colour has no scopes, and no other variable is hidden. Red, then change `src/generator/scopes.ts`.
- [x] Test: a file applied before this change gets the new scopes on the next Apply, with the same IDs.
- [x] Add the rule to spec section 2.
