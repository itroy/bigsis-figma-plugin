# Step 0 review: follow-ups

Minor findings from the branch review, recorded rather than fixed.

- `scripts/build.mts`: panel code containing `<!--` followed by `<script` would
  give a blank panel with no build error. No current code does. Worth fixing
  before step 3 (Panel).
- `tests/seed.test.ts`: the "primary ramp keeps the seeded values" test checks
  only steps 500 and 600, not all 11.
- `tests/seed.test.ts`: when several brand colours are wrong, only the first in
  each slot is named per run.
- `vitest.config.ts`: test runs print a Vite warning about module syntax.
  Renaming it to `vitest.config.mts` should clear it (untested).
- An alias typed with no braces at all (`color.brand.primary.600`) isn't caught
  by the seed tests.
