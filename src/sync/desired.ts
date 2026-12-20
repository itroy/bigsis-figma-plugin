import { GRID_MODES, type TokenSet } from "../generator";
import type { Token, TokenMap } from "../generator/tokens";

export type Rgba = { r: number; g: number; b: number; a: number };
/** `alias` is the target's variable key. */
export type DesiredValue = { alias: string } | Rgba | number | string;

export type DesiredVariable = {
  collection: string;
  /** Slashes become folders in Figma, e.g. "color/brand/primary/500". */
  name: string;
  type: "COLOR" | "FLOAT" | "STRING";
  scopes: readonly VariableScope[];
  description?: string;
  /** By mode name. */
  values: Record<string, DesiredValue>;
};

export type DesiredCollection = {
  name: string;
  modes: readonly string[];
  variables: DesiredVariable[];
};

/**
 * Token types Figma has a variable for. Shadows, durations and easings have
 * none. Letter spacing and the display line height are percentages, which a
 * number variable can't carry, so they live on the text styles.
 */
const VARIABLE_TYPES: Record<string, DesiredVariable["type"]> = {
  color: "COLOR",
  spacing: "FLOAT",
  sizing: "FLOAT",
  dimension: "FLOAT",
  borderRadius: "FLOAT",
  borderWidth: "FLOAT",
  opacity: "FLOAT",
  fontSizes: "FLOAT",
  lineHeights: "FLOAT",
  fontFamilies: "STRING",
  fontWeights: "STRING",
};

export const variableName = (path: string): string => path.split(".").join("/");
export const variableKey = (collection: string, name: string): string => `${collection}/${name}`;

function parseHex(hex: string): Rgba | undefined {
  const digits = /^#([0-9a-f]{6}(?:[0-9a-f]{2})?)$/i.exec(hex)?.[1];
  if (!digits) return undefined;
  const channel = (i: number) => parseInt(digits.slice(i, i + 2), 16) / 255;
  return { r: channel(0), g: channel(2), b: channel(4), a: digits.length === 8 ? channel(6) : 1 };
}

function literal(path: string, { $value, $type }: Token): DesiredValue {
  const type = VARIABLE_TYPES[$type];
  if (type === "STRING" && typeof $value === "string") return $value;
  if (type === "FLOAT") {
    if (typeof $value === "number") return $value;
    // Figma reads number variables bound to opacity as 0 to 100.
    const percent = /^(\d+(?:\.\d+)?)%$/.exec(String($value))?.[1];
    if (percent) return Number(percent);
  }
  const colour = type === "COLOR" && parseHex(String($value));
  if (colour) return colour;
  throw new Error(`${path}: ${JSON.stringify($value)} is not a valid ${$type} value`);
}

export function desiredCollections(tokens: TokenSet): DesiredCollection[] {
  const layers: { name: string; modes: [mode: string, tokens: TokenMap][] }[] = [
    { name: "Primitives", modes: [["Value", tokens.primitives]] },
    {
      name: "Semantic",
      modes: [
        ["Light", tokens.semantic.Light],
        ["Dark", tokens.semantic.Dark],
      ],
    },
    { name: "Component", modes: [["Value", tokens.component]] },
    { name: "Grid", modes: GRID_MODES.map((mode) => [mode, tokens.grid[mode]]) },
  ];

  // Which variable holds each token, so aliases can point at it.
  const keyOf = new Map<string, string>();
  for (const { name, modes } of layers) {
    for (const [path, token] of modes[0]![1]) {
      if (VARIABLE_TYPES[token.$type]) keyOf.set(path, variableKey(name, variableName(path)));
    }
  }

  const valueOf = (path: string, token: Token): DesiredValue => {
    const target = /^\{([^{}]+)\}$/.exec(String(token.$value))?.[1];
    if (!target) return literal(path, token);
    const alias = keyOf.get(target);
    if (!alias) throw new Error(`${path}: alias {${target}} is not a variable`);
    return { alias };
  };

  return layers.map(({ name, modes }) => ({
    name,
    modes: modes.map(([mode]) => mode),
    variables: [...modes[0]![1]].flatMap(([path, token]): DesiredVariable[] => {
      const type = VARIABLE_TYPES[token.$type];
      if (!type) return [];
      const values = modes.map(([mode, map]): [string, DesiredValue] => {
        const inMode = map.get(path);
        if (!inMode) throw new Error(`${path}: missing in ${name} ${mode}`);
        return [mode, valueOf(path, inMode)];
      });
      const scopes = tokens.scopes.get(path);
      if (!scopes) throw new Error(`${path}: no scopes`);
      return [
        {
          collection: name,
          name: variableName(path),
          type,
          scopes,
          ...(token.$description && { description: token.$description }),
          values: Object.fromEntries(values),
        },
      ];
    }),
  }));
}

export type FontRole = "display" | "body" | "mono";

export type DesiredTextStyle = {
  name: string;
  role: FontRole;
  description?: string;
  textCase: "ORIGINAL" | "UPPER";
  family: string;
  weight: string;
  fontSize: number;
  lineHeight: { unit: "PIXELS" | "PERCENT"; value: number };
  /** In percent. */
  letterSpacing: number;
  /** The variable each field binds to, by variable key. */
  bindings: { family: string; weight: string; fontSize: string; lineHeight?: string };
};

export function desiredTextStyles({ primitives, textStyles }: TokenSet): DesiredTextStyle[] {
  return textStyles.map((style) => {
    const read = (alias: string): { path: string; value: string } => {
      const path = /^\{([^{}]+)\}$/.exec(alias)?.[1] ?? "";
      const token = primitives.get(path);
      if (!token) throw new Error(`${style.path}: ${alias} does not exist`);
      return { path, value: String(token.$value) };
    };
    const number = (alias: string): number => {
      const value = parseFloat(read(alias).value);
      if (Number.isNaN(value)) throw new Error(`${style.path}: ${alias} is not a number`);
      return value;
    };
    // Figma reads a bound line height as pixels, so a percentage can't be bound.
    const isRelative = read(style.lineHeight).value.endsWith("%");
    const key = (alias: string) => variableKey("Primitives", variableName(read(alias).path));
    return {
      name: style.name,
      role: read(style.fontFamily).path.split(".").pop() as FontRole,
      ...(style.description && { description: style.description }),
      textCase: style.textCase,
      family: read(style.fontFamily).value,
      weight: read(style.fontWeight).value,
      fontSize: number(style.fontSize),
      lineHeight: { unit: isRelative ? "PERCENT" : "PIXELS", value: number(style.lineHeight) },
      letterSpacing: number(style.letterSpacing),
      bindings: {
        family: key(style.fontFamily),
        weight: key(style.fontWeight),
        fontSize: key(style.fontSize),
        ...(!isRelative && { lineHeight: key(style.lineHeight) }),
      },
    };
  });
}
