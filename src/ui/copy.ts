import type { GridMode } from "../generator";

/**
 * Every word the panel shows. Troy owns all of it.
 *
 * Plain entries use the words in Troy's spec. Entries starting TODO-TROY have no
 * words in the spec yet: the text after it says what the message is for.
 */
export const copy = {
  heading: "BIGSIS Design System",

  brandColour: "Brand colour",
  baselineUnit: "Baseline unit",
  fonts: { display: "Display font", body: "Body font", mono: "Mono font" },
  rounding: "Font sizes are rounded to the nearest whole pixel.",
  viewports: {
    Mobile: "Mobile viewport",
    Tablet: "Tablet viewport",
    Desktop: "Desktop viewport",
    Wide: "Wide viewport",
  } satisfies Record<GridMode, string>,
  columnWidth: "column width",
  margin: "margin",
  fullWidth: "full width",

  changePreview: "Change preview",
  valuesChange: (count: number) => `${count} values change`,
  new: (count: number) => `${count} new`,
  noLongerUsed: (count: number) => `${count} no longer used`,
  apply: "Apply",

  // Headings in the change preview
  newModes: "TODO-TROY modes that will be added",
  conflicts: "TODO-TROY left alone: the name is taken by another type of variable",
  scopes: "TODO-TROY where Figma offers it",
  description: "TODO-TROY description",
  close: "TODO-TROY close",

  // Problems
  badColour: "TODO-TROY needs a colour like #9D48C3",
  badFont: "TODO-TROY needs a font name",
  badWidth: "TODO-TROY needs a whole number",
  tooNarrow: (minimum: number) => `TODO-TROY too narrow, needs at least ${minimum}`,
  badSetting: "TODO-TROY this setting doesn't work",
  fileChanged: "TODO-TROY the file changed, check the preview and apply again",
  skippedModes: "TODO-TROY modes this Figma plan doesn't allow",
  failures: "TODO-TROY variables that could not be written",
  failure: "TODO-TROY something went wrong",
};
