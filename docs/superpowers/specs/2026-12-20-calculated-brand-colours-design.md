# Calculated Brand Colours — Design

**Date:** 2026-12-20
**Status:** Option A chosen by Troy; this write-up is waiting for approval
**Changes:** section 3 of the [plugin design](2026-12-19-bigsis-figma-plugin-design.md), which says slot names are "not recipes for deriving colour"

## Intent

Choose one brand colour and get four more that belong with it. Any of the four
can still be set by hand.

## Approaches

| Approach | Trade-off | Decision |
|---|---|---|
| A. A recipe for each name | Each name means something, and the four stay distinct for most brands. More rules to hold | **Chosen** |
| B. Fixed turns around the OKLCH wheel | One simple rule, and today's colours barely change. Tuned to purple: blue gives two peaches, yellow three blues | Rejected |

## The recipes

| Slot | Hue | Strength and lightness |
|---|---|---|
| `complementary` | Opposite on the painter's wheel (red–green, yellow–purple, blue–orange) | Brand's HSL saturation × 1.55, at most 80%. Same HSL lightness |
| `muted` | Same | 35% of the brand's OKLCH chroma. Same OKLCH lightness |
| `flipped` | The exact RGB inverse | From the inverse |
| `zany` | 150° or 210° round the HSL wheel, whichever is further in OKLCH hue from both `complementary` and `flipped` | Brand's HSL saturation × 1.55, at most 90%. Same HSL lightness |

The painter's wheel maps HSL hues 0, 30, 60, 120, 240, 300 to 0, 60, 120, 180,
240, 300, with straight lines between.

**Contrast:** if text on any of a colour's surfaces or fills would fall below
4.5:1, the colour is lightened in steps of 0.005 OKLCH lightness until it
passes. Tested on 4,096 brand colours: 2 to 7% of colours need it, the most any
moves is 0.09, and all four slots then pass every time.

Ramps and semantic colours are built from the result exactly as they are now.

## Automatic or by hand

- Each of the four is automatic until the designer sets it. Automatic colours
  follow the brand colour as it changes.
- One set by hand stays put, and has a control to make it automatic again.
- Only colours set by hand are saved in the file.
- Files saved before this: a slot still at its old default becomes automatic.
  Any other value is kept as set by hand.
- Nothing reaches the file until the change preview has been seen and Apply
  pressed, as now.

```
Brand colour     [■] #9D48C3
Complementary    [■] #E5C726
Muted            [■] #846A92
Flipped          [■] #2F80ED   ↺      ← set by hand; ↺ makes it automatic
Zany             [■] #C0E526
```

## What to expect

- Default `complementary` moves from `#E8C22E` to `#E5C726` and `zany` from
  `#C2E32A` to `#C0E526`, with their ramps. `muted` and `flipped` don't change.
- An orange brand gets two similar blues for `complementary` and `flipped`.
- A grey brand gives greys. Black gives black and white.

## Non-goals

- Choosing between harmony rules in the panel.
- Choosing the shade used for primary (a separate item).
- Changing a brand colour the designer picked, even where its contrast is low.

## Left to the builder

- The control's icon. Its label is Troy's copy, so it starts `TODO-TROY`.
- The recipes are a pure part of the generator. The numbers above live there and
  nowhere else.
