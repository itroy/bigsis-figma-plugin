# Step 1 review: follow-ups

Minor findings from the generator's branch review, recorded rather than fixed.

Before step 3 (Panel):

- `settings.ts`: settings with a missing part (no `fonts`, say) give a raw
  `TypeError`, not a `SettingError`. TypeScript prevents this today, but saved
  settings read from plugin data won't be type-checked.
- `grid.ts`: the smallest viewport that works appears only in the error text, so
  the panel can't show it without reading a developer message. A `minimum` field
  on the error would fix that.
- `generate()` returns the seed's own semantic and component maps, and
  `DEFAULT_SETTINGS` can be edited in place. Copy the defaults before changing
  them, or make both types readonly.

Any time:

- Only core tokens go through the scaling rules. A plain number typed into
  `component.json` or a grid file, instead of an alias, would not scale and no
  test would notice. None exist today.
- `scopes.test.ts` checks only some token types against their scopes.

**Update 2026-12-19:** the three listed before step 3 were fixed in step 3.
