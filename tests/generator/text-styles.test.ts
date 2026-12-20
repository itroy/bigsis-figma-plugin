import { expect, test } from "vitest";
import { seed } from "../../src/generator/seed";
import { textStyles } from "../../src/generator/text-styles";
import { flattenTokens } from "../../src/generator/tokens";

test("names follow the spec", () => {
  expect(textStyles(seed.core).map((style) => style.name)).toEqual([
    "Display",
    "Display/XL",
    "Display/2XL",
    "Display/3XL",
    "Display/4XL",
    "Display/5XL",
    "Display/6XL",
    "Heading/XL",
    "Heading/LG",
    "Heading/MD",
    "Heading/SM",
    "Body/LG",
    "Body/MD",
    "Body/SM",
    "Label/MD",
    "Label/SM",
    "Overline",
    "Code",
  ]);
});

test("styles keep aliases and text case", () => {
  expect(textStyles(seed.core).find((style) => style.name === "Overline")).toEqual({
    name: "Overline",
    path: "text.overline",
    description: "Eyebrows and section markers.",
    textCase: "UPPER",
    fontFamily: "{font.family.body}",
    fontWeight: "{font.weight.medium}",
    fontSize: "{font.size.2xs}",
    lineHeight: "{font.lineHeight.2xs}",
    letterSpacing: "{font.letterSpacing.wider}",
  });
});

test("Display/XL to 6XL look like Display, at 7xl to 12xl", () => {
  const styles = new Map(textStyles(seed.core).map((style) => [style.name, style]));
  const { name: _name, path: _path, description: _description, ...display } = styles.get("Display")!;
  ["XL", "2XL", "3XL", "4XL", "5XL", "6XL"].forEach((size, i) => {
    expect(styles.get(`Display/${size}`)).toEqual({
      ...display,
      name: `Display/${size}`,
      path: `text.display-${size.toLowerCase()}`,
      fontSize: `{font.size.${i + 7}xl}`,
      lineHeight: `{font.lineHeight.${i + 7}xl}`,
    });
  });
});

test("a text token without a style name is named", () => {
  const odd = flattenTokens({ text: { odd: { $type: "typography", $value: {} } } });
  expect(() => textStyles(odd)).toThrow("text.odd");
});
