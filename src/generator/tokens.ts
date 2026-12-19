export type Token = { $value: unknown; $type: string; $description?: string };
/** Keyed by dotted path, e.g. "color.brand.primary.500". */
export type TokenMap = ReadonlyMap<string, Token>;

const ALIAS = /\{([^{}]+)\}/g;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

export function flattenTokens(tree: object): TokenMap {
  const tokens = new Map<string, Token>();
  const walk = (node: Record<string, unknown>, path: string[]) => {
    if ("$value" in node) {
      tokens.set(path.join("."), node as Token);
      return;
    }
    for (const [key, child] of Object.entries(node)) {
      if (!key.startsWith("$") && isObject(child)) walk(child, [...path, key]);
    }
  };
  walk(tree as Record<string, unknown>, []);
  return tokens;
}

/** Paths inside {…}, at any depth of a composite value. */
export function findAliases(value: unknown): string[] {
  if (typeof value === "string") {
    return [...value.matchAll(ALIAS)].map((match) => match[1]!);
  }
  return isObject(value) ? Object.values(value).flatMap(findAliases) : [];
}

/** Strings with a brace left over once complete aliases are removed. */
function findMalformed(value: unknown): string[] {
  if (typeof value === "string") return /[{}]/.test(value.replace(ALIAS, "")) ? [value] : [];
  return isObject(value) ? Object.values(value).flatMap(findMalformed) : [];
}

/**
 * Follows every alias in `tokens` through `pool`. Returns one message per
 * problem. Paths in `derived` are computed elsewhere and count as resolved.
 */
export function checkAliases(
  tokens: TokenMap,
  pool: TokenMap,
  derived: ReadonlySet<string> = new Set(),
): string[] {
  const follow = (value: unknown, trail: string[]): string[] =>
    findAliases(value).flatMap((alias) => {
      if (trail.includes(alias)) {
        return [`${trail[0]}: alias loop ${[...trail, alias].join(" > ")}`];
      }
      if (derived.has(alias)) return [];
      const target = pool.get(alias);
      if (!target) return [`${trail[0]}: alias {${alias}} does not exist`];
      return follow(target.$value, [...trail, alias]);
    });
  return [...tokens].flatMap(([path, token]) => [
    ...findMalformed(token.$value).map((value) => `${path}: malformed alias "${value}"`),
    ...follow(token.$value, [path]),
  ]);
}
