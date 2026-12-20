# Step 10: Text Style Order Plan

**Goal:** Figma lists Display/XL to 6XL, and every other folder, in order.

**Spec:** [design](../specs/2026-12-19-bigsis-figma-plugin-design.md), section 5.

**Approach:** Figma adds new styles last, so one added in a later version lands out of place. The plan compares each folder's listed order with the generator's, and Apply moves each style after the one before it with `moveLocalTextStyleAfter`.

## Tasks

- [x] Tests: a style added later is put in place and shown in the preview; a newly created one lands in its place; a designer's own styles don't count; a failed move is named. Red, then green.
- [x] Show it in the change preview.
- [x] Update the spec.

**Open:** whether `Display` is renamed so it can sit in the `Display/` folder. Troy decides.
