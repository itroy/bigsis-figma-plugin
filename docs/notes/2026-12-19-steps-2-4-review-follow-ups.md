# Steps 2 to 4 review: follow-ups

Nothing here has run in real Figma yet, only against stand-ins in `tests/support`.

## Check in real Figma

1. The panel opens and the first preview arrives.
2. Apply in an empty file, then see "0 values change".
3. Change the display font while the styles are in use, including on a layer of
   your own in another weight, and on a page that isn't open.
4. Pick a font with no Bold, then one that isn't on this computer.
5. A bound line height reads as pixels, and 40 on an opacity variable means 40%.
6. One undo reverts one Apply.
7. A file on the Starter plan.
8. Half-pixel margins in real frames, for example a 393 wide Mobile viewport.
9. Opening the font list with a full set of Figma fonts is quick enough.

## Minor, not fixed

- The font list stops at 60 matches without saying so.
- Choosing "Custom width" and typing nothing leaves the menu on "Custom width".
- With two invalid settings, only the first shows its message.
- Keyboard focus drops to the page after Apply, because the button turns off.
- After reopening the panel on a Starter plan, the modes it can't add count as
  new until the next Apply.
