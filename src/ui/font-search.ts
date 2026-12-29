const plain = (text: string) => text.trim().toLowerCase();

/** Names starting with the search come first. */
export function searchFonts(families: readonly string[], search: string, limit: number): string[] {
  const wanted = plain(search);
  const starts = families.filter((family) => plain(family).startsWith(wanted));
  const contains = families.filter((family) => plain(family).indexOf(wanted) > 0);
  return [...starts, ...contains].slice(0, limit);
}

export const exactFont = (families: readonly string[], text: string): string | undefined =>
  families.find((family) => plain(family) === plain(text));
