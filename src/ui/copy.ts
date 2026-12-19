import type { GridMode } from "../generator";
import type { TextStyleField } from "../sync/text-styles";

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
  customWidth: "Custom width",
  default: "default",
  columnWidth: "column width",
  margin: "margin",
  fullWidth: "full width",

  changePreview: "Change preview",
  valuesChange: (count: number) => (count === 1 ? "1 value changes" : `${count} values change`),
  new: (count: number) => `${count} new`,
  noLongerUsed: (count: number) => `${count} no longer used`,
  apply: "Apply",

  textStyles: "Text styles",
  textStyleFields: {
    family: "font family",
    weight: "weight",
    fontSize: "size",
    lineHeight: "line height",
    letterSpacing: "letter spacing",
    textCase: "TODO-TROY capitals",
    description: "TODO-TROY description",
  } satisfies Record<TextStyleField, string>,

  // Headings in the change preview
  newModes: "TODO-TROY modes that will be added",
  conflicts: "TODO-TROY left alone: the name is taken by another type of variable",
  aliasConflicts: "TODO-TROY left alone: they use one of those variables",
  scopes: "TODO-TROY where Figma offers it",
  description: "TODO-TROY description",
  close: "TODO-TROY close",

  // Problems
  badColour: "TODO-TROY needs a colour like #9D48C3",
  badFont: "TODO-TROY needs a font name",
  missingWeights: "TODO-TROY left unchanged: this font doesn't have the weight",
  badWidth: "TODO-TROY needs a whole number",
  tooNarrow: (minimum: number) => `TODO-TROY too narrow, needs at least ${minimum}`,
  badSetting: "TODO-TROY this setting doesn't work",
  fileChanged: "TODO-TROY the file changed, check the preview and apply again",
  skippedModes: "TODO-TROY modes this Figma plan doesn't allow",
  failures: "TODO-TROY could not be written",
  failure: "TODO-TROY something went wrong",
};
