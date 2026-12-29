# Step 5 review: follow-ups

The review's critical and important findings are fixed. Relinking itself has
only run against the stand-in in `tests/support/fake-page.ts`.

## Check in real Figma

1. Text with a bold, underlined or linked word inside a text style: the word
   keeps its look and the text keeps its style. If Figma takes the style off,
   the layer is named as a failure.
2. A component copy set to Dark, with its main component on the same page.
3. A layer selected inside a Dark frame.
4. Gradients and see-through colours keep their opacity.
5. Empty text, and text whose font isn't installed.
6. How long a page with thousands of layers takes. The scan pauses so Figma can
   respond; the press does not.

## Minor, not fixed

- Prototype actions that set a variable or a mode still use the old file's, and
  aren't listed.
- A layer with both a pattern fill and a linked colour will probably fail. It
  would be named.
- After an undo the numbers are out of date until the selection changes or the
  Relink tab is pressed again.
