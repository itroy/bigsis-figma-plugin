# Next items from testing in Figma

Logged 2026-12-20 from Troy's notes after testing the plugin in Figma.

| # | Troy's note | Status |
|---|---|---|
| 1 | `grid/column`: update to "count", as this is the label used in Figma | Built on `feature/grid-count`; check in Figma |
| 2 | `display/heading/2xl-6xl`: add display/heading 2xl to 6xl sizing based on calculations | Built on `feature/display-sizes`; check in Figma |
| 3 | `colour/brand/primary`: allow users to select the shade used for primary; show these colours in the panel and allow users to customise them | Pickers for all five brand colours built on `feature/brand-pickers`; check in Figma. Choosing the shade: later, separately |
| 4 | Hide primitives from fill and stroke: only semantic colours are shown when picking from the colour library | Built on `feature/hide-primitives`; check in Figma |

## 1. Rename to `grid/count`

The sync matches by name, so a plain rename would create a second variable and
leave designs linked to the old one. The existing variable has to be renamed in
place, which keeps its ID.

## 2. Display sizes

Decided by Troy 2026-12-20: new sizes 7xl to 12xl, used by Display/XL to 6XL,
each 1.25 times the one before. Display line heights are 95% of the font size.
The values and the rule are in spec section 4.

## 3. Brand colours and shades

Decided by Troy 2026-12-20: pickers for complementary, muted, flipped and zany
are in version 1, after the brand colour, with semantic colours under `brand/`.

Still to do, separately: choosing the shade used for primary. Today that is 600
for buttons, 500 for borders and focus, 300 for fills. Hover, pressed and Dark
values would have to follow, and contrast has to hold.

## 4. Hide primitive colours

Hidden from every colour picker. Layers already using one keep it.

The four other brand colours existed only as primitives, so this hid them until
item 3 gave them semantic colours.

## Check in real Figma

1. After Apply, primitive colours are gone from the fill, stroke and effect
   pickers, and layers already using one keep their colour.
2. `grid/columns` becomes `grid/count`, and a layout grid linked to it stays linked.
3. The layout grid's Count field offers `grid/count`.
4. Display/XL to 6XL look right, with a line height of 95%. The largest is 229px at
   baseline 24, 458px at 48.
5. The four new pickers work, and `brand/muted/fill` and the rest appear in the colour picker.
6. `Display` becomes `Display/LG`, and text using it stays linked.
7. The Display folder lists LG, XL, 2XL … 6XL in order after Apply, and the next
   preview no longer lists the order as a change. This relies on Figma returning
   styles in the order the panel shows them, which its docs don't promise.
8. Changing the brand colour changes the other four, one set by hand stays, and ↺
   makes it automatic again. Reopening the plugin remembers which were set by hand.

## Found along the way

- Text on the brand colour's own Dark fill (`fg/on-brand-primary` on
  `brand/primary/fill`) can fall below AA for about 5% of brand colours, at worst
  3.75:1 (`#BB22FF`). Colours set by hand in the other four pickers can do the
  same. The default purple passes. Not fixed: the plugin would have to change or
  warn about a colour the designer chose.
