# Step 0 review: follow-ups

Minor findings from the branch review, recorded rather than fixed.

- `scripts/build.mts`: panel code containing `<!--` followed by `<script` would
  give a blank panel with no build error. No current code does. Worth fixing
  before step 3 (Panel).
- `vitest.config.ts`: test runs print a Vite warning about module syntax.
  Renaming it to `vitest.config.mts` should clear it (untested).
- An alias typed with no braces at all (`color.brand.primary.600`) isn't caught
  by the seed tests.

**Update 2026-12-19:** the first two were fixed in step 3 (Panel).
