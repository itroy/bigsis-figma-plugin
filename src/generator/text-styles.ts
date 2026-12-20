import type { TokenMap } from "./tokens";

export type TextStyle = {
  /** As shown in Figma, e.g. "Heading/XL". */
  name: string;
  path: string;
  description?: string;
  textCase: "ORIGINAL" | "UPPER";
  // Aliases such as "{font.size.4xl}", so the style can be bound to variables.
  fontFamily: string;
  fontWeight: string;
  fontSize: string;
  lineHeight: string;
  letterSpacing: string;
};

const NAMES: Record<string, string> = {
  "text.display-lg": "Display/LG",
  "text.display-xl": "Display/XL",
  "text.display-2xl": "Display/2XL",
  "text.display-3xl": "Display/3XL",
  "text.display-4xl": "Display/4XL",
  "text.display-5xl": "Display/5XL",
  "text.display-6xl": "Display/6XL",
  "text.heading-xl": "Heading/XL",
  "text.heading-lg": "Heading/LG",
  "text.heading-md": "Heading/MD",
  "text.heading-sm": "Heading/SM",
  "text.body-lg": "Body/LG",
  "text.body-md": "Body/MD",
  "text.body-sm": "Body/SM",
  "text.label-md": "Label/MD",
  "text.label-sm": "Label/SM",
  "text.overline": "Overline",
  "text.code": "Code",
};

export function textStyles(core: TokenMap): TextStyle[] {
  return [...core]
    .filter(([, token]) => token.$type === "typography")
    .map(([path, token]) => {
      const name = NAMES[path];
      if (!name) throw new Error(`${path}: no text style name for this token`);
      const value = token.$value as Record<string, string>;
      const property = (key: string): string => {
        const alias = value[key];
        if (!alias) throw new Error(`${path}: ${key} is missing`);
        return alias;
      };
      return {
        name,
        path,
        ...(token.$description && { description: token.$description }),
        textCase: value.textCase === "uppercase" ? "UPPER" : "ORIGINAL",
        fontFamily: property("fontFamily"),
        fontWeight: property("fontWeight"),
        fontSize: property("fontSize"),
        lineHeight: property("lineHeight"),
        letterSpacing: property("letterSpacing"),
      };
    });
}
