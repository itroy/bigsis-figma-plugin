# Next items from testing in Figma

Logged 2026-12-20 from Troy's notes after testing the plugin in Figma.

| # | Troy's note | Status |
|---|---|---|
| 1 | `grid/column`: update to "count", as this is the label used in Figma | Built on `feature/grid-count`; check in Figma |
| 2 | `display/heading/2xl-6xl`: add display/heading 2xl to 6xl sizing based on calculations | Needs Troy's answers |
| 3 | `colour/brand/primary`: allow users to select the shade used for primary; show these colours in the panel and allow users to customise them | Needs Troy's answers, then a design |
| 4 | Hide primitives from fill and stroke: only semantic colours are shown when picking from the colour library | Built on `feature/hide-primitives`; check in Figma |

## 1. Rename to `grid/count`

The sync matches by name, so a plain rename would create a second variable and
leave designs linked to the old one. The existing variable has to be renamed in
place, which keeps its ID.

## 2. Display and heading sizes

`font/size/2xl` to `6xl` already exist as variables (24, 30, 36, 48, 60). The
text styles use them as Heading/MD 2xl, Heading/LG 3xl, Heading/XL 4xl and
Display 6xl. Nothing uses 5xl.

Open questions:

- Is this new text styles, and under which names?
- Do they use the existing sizes, or new ones from a calculation? Choosing a
  type-scale method is a version 1 non-goal in the spec.

## 3. Brand shades in the panel

Open questions:

- "Shade used for primary": the step the semantic colours point at? Today that
  is 600 for buttons, 500 for borders and focus, 300 for fills. Hover, pressed
  and Dark values would have to follow, and contrast has to hold.
- "These colours": the 11 steps of the primary ramp, or the other four brand
  slots? Pickers for the other slots are a version 1 non-goal in the spec.

## 4. Hide primitive colours

Hidden from every colour picker. Layers already using one keep it.

Side effect: `complementary`, `muted`, `flipped` and `zany` exist only as
primitives, with no semantic colour pointing at them, so they can't be picked
until they have one. Best decided together with item 3.

## Check in real Figma

1. After Apply, primitive colours are gone from the fill, stroke and effect
   pickers, and layers already using one keep their colour.
2. `grid/columns` becomes `grid/count`, and a layout grid linked to it stays linked.
3. The layout grid's Count field offers `grid/count`.
