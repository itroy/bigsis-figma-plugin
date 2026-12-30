import type { GridMode, OtherSlot } from "../generator";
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
  slotColours: {
    complementary: "Complementary",
    muted: "Muted",
    flipped: "Flipped",
    zany: "Zany",
  } satisfies Record<OtherSlot, string>,
  automaticColour: "TODO-TROY calculate from the brand colour again",
  baselineUnit: "Baseline unit",
  gridColour: "Grid colour",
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
  styleOrder: "TODO-TROY order in the list",

  // The relink tab
  settingsTab: "Settings",
  relink: "Relink",
  wholePage: "Whole page",
  selected: (count: number) => (count === 1 ? "1 selected layer" : `${count} selected layers`),
  linksWillMove: (count: number) => (count === 1 ? "1 link will move" : `${count} links will move`),
  linksMoved: (count: number) => (count === 1 ? "1 link moved" : `${count} links moved`),
  linkKinds: { variables: "Variables", textStyles: "Text styles", modes: "Modes" },
  noMatch: (count: number) => `${count} with no match`,
  componentCopies: (count: number) =>
    count === 1 ? "1 component copy left alone" : `${count} component copies left alone`,
  stuckLinks: (count: number) => `TODO-TROY ${count} the plugin can't change`,
  copiesElsewhere: (count: number) =>
    `TODO-TROY copies outside the selection that will also change: ${count}`,
  applyFirst: "TODO-TROY this file has no variables yet, apply the settings first",
  layersChanged: "TODO-TROY the layers changed, check the preview and relink again",
  relinkFailures: "TODO-TROY layers that could not be changed",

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
