import { expect, test } from "vitest";
import { exactFont, searchFonts } from "../../src/ui/font-search";

const FONTS = ["Noto Sans", "Open Sans", "PT Sans", "Sansita", "Roboto"];

test("names that start with the search come first", () => {
  expect(searchFonts(FONTS, " sans ", 10)).toEqual(["Sansita", "Noto Sans", "Open Sans", "PT Sans"]);
});

test("an empty search lists everything, up to the limit", () => {
  expect(searchFonts(FONTS, "", 2)).toEqual(["Noto Sans", "Open Sans"]);
});

test("only a whole name counts as a choice, in any case", () => {
  expect(exactFont(FONTS, " roboto ")).toBe("Roboto");
  expect(exactFont(FONTS, "Rob")).toBeUndefined();
});
