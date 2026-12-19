import { expect, test } from "vitest";
import { checkAliases, findAliases, flattenTokens } from "../../src/generator/tokens";

const t = ($value: unknown) => ({ $value, $type: "x" });

test("flattenTokens uses dotted paths and ignores $ keys on groups", () => {
  const map = flattenTokens({ a: { $description: "group", b: t(1) } });
  expect([...map.keys()]).toEqual(["a.b"]);
});

test("findAliases looks inside objects and arrays", () => {
  expect(findAliases([{ color: "{a.b}", x: 1 }, { font: "{c}" }])).toEqual(["a.b", "c"]);
});

test("a missing target names the token and the alias", () => {
  const m = flattenTokens({ a: t("{nope}") });
  expect(checkAliases(m, m)).toEqual(["a: alias {nope} does not exist"]);
});

test("a missing target inside a composite value is reported", () => {
  const m = flattenTokens({ text: t({ fontFamily: "{nope}" }) });
  expect(checkAliases(m, m)).toEqual(["text: alias {nope} does not exist"]);
});

test("a loop is reported", () => {
  const m = flattenTokens({ a: t("{b}"), b: t("{a}") });
  expect(checkAliases(m, m)).toEqual(["a: alias loop a > b > a", "b: alias loop b > a > b"]);
});

test("chains and derived paths resolve", () => {
  const m = flattenTokens({ a: t("{b}"), b: t(1), c: t("{d}") });
  expect(checkAliases(m, m, new Set(["d"]))).toEqual([]);
});

test.each(["{b", "b}", "{}"])("a malformed alias %s is reported, even inside a composite value", (bad) => {
  const m = flattenTokens({ a: t({ color: bad }), b: t(1) });
  expect(checkAliases(m, m)).toEqual([`a: malformed alias "${bad}"`]);
});
