# Default primary ramp: `buildRamp` doesn't reproduce the seed

**Resolved 2026-12-19.** The default brand colour is now `#9D48C3`, anchored at
step 500, and the seeded ramp is `buildRamp`'s own output for it. Feeding that
colour back in reproduces the seed exactly, and a test checks it. The rest of
this note describes the original blue ramp.

Found while planning step 0. Affects step 1 (Generator).

- Spec section 3 builds the primary ramp from the chosen hex with `buildRamp`.
- Prompt 1 also says that at default settings the output must match the seed
  values exactly.
- Both can't hold as written. `buildRamp` keeps only the anchor step verbatim
  and re-hues the rest, so feeding it any step of the seeded ramp changes most
  of the other steps slightly. With `#4A63F0` (step 500) as the hex, for
  example, 600 goes from `#3949D6` to `#3849D6`, and 950 from `#171B40` to
  `#131C40`. All 11 possible anchors were tried; none reproduces the ramp.
- The spec also doesn't say which step is "the seeded ramp's anchor colour".

Decisions that were needed before step 1:

1. Which step is the default anchor.
2. Whether the default hex returns the seeded ramp untouched (a special case),
   or the seeded ramp is replaced once with `buildRamp`'s output.
