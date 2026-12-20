/** Names used by the earlier generator, or by this one before a rename, and what they became. */
const RENAMES: [earlier: RegExp, today: string][] = [
  [/^color\/brand\/hero\/(\d+)$/, "color/brand/primary/$1"],
  [/^color\/brand\/(\d+)$/, "color/brand/primary/$1"],
  [/^brand\/hero\/(.+)$/, "brand/primary/$1"],
  [/^fg\/on-brand-hero$/, "fg/on-brand-primary"],
  [/^grid\/columns$/, "grid/count"],
];

/** The names to look for in this file, best first. */
export function namesHere(name: string): string[] {
  const rule = RENAMES.find(([earlier]) => earlier.test(name));
  return rule ? [name, name.replace(rule[0], rule[1])] : [name];
}
