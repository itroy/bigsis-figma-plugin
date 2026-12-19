import type { SyncResult } from "./apply";
import type { DesiredTextStyle, FontRole } from "./desired";

/** The parts of Figma the text styles need. */
export type TextPort = {
  listAvailableFontsAsync: () => Promise<{ fontName: FontName }[]>;
  loadFontAsync: (font: FontName) => Promise<void>;
  getLocalTextStylesAsync: () => Promise<TextStyle[]>;
  createTextStyle: () => TextStyle;
};

export type TextStyleField =
  | keyof DesiredTextStyle["bindings"]
  | "letterSpacing"
  | "textCase"
  | "description";

export type TextStylePlan = {
  created: string[];
  changed: { name: string; fields: TextStyleField[] }[];
  /** Left unchanged: the chosen font has no such weight, or isn't installed. */
  missing: { name: string; role: FontRole; family: string; weight: string }[];
  unchanged: number;
};

type Variables = ReadonlyMap<string, Variable>;

const FIGMA_FIELD = {
  family: "fontFamily",
  // Our weights are names such as "Bold", which Figma calls a font's style.
  weight: "fontStyle",
  fontSize: "fontSize",
  lineHeight: "lineHeight",
} as const satisfies Record<keyof DesiredTextStyle["bindings"], VariableBindableTextField>;

const close = (a: number, b: number) => Math.abs(a - b) < 0.0001;

const inPixels = (height: LineHeight, wanted: number): boolean =>
  height.unit === "PIXELS" && close(height.value, wanted);

const hasRawValue = (style: TextStyle, wanted: DesiredTextStyle): Record<TextStyleField, boolean> => ({
  family: style.fontName.family === wanted.family,
  weight: style.fontName.style === wanted.weight,
  fontSize: close(style.fontSize, wanted.fontSize),
  lineHeight: inPixels(style.lineHeight, wanted.lineHeight),
  letterSpacing:
    style.letterSpacing.unit === "PERCENT" && close(style.letterSpacing.value, wanted.letterSpacing),
  textCase: style.textCase === wanted.textCase,
  description: wanted.description === undefined || style.description === wanted.description,
});

/**
 * The fields that need writing. A bound field follows its variable, so only
 * the binding counts. `usable` says which variables can be bound.
 */
function differingFields(
  style: TextStyle,
  wanted: DesiredTextStyle,
  variables: Variables,
  usable: (key: string) => boolean,
): TextStyleField[] {
  const raw = hasRawValue(style, wanted);
  return (Object.keys(raw) as TextStyleField[]).filter((field) => {
    const key = field in wanted.bindings && wanted.bindings[field as keyof typeof FIGMA_FIELD];
    if (!key) return !raw[field];
    const boundId = style.boundVariables?.[FIGMA_FIELD[field as keyof typeof FIGMA_FIELD]]?.id;
    return usable(key) ? !boundId || boundId !== variables.get(key)?.id : !!boundId || !raw[field];
  });
}

/** By name. Figma allows two styles with one name; the first is ours. */
async function readStyles(api: TextPort): Promise<Map<string, TextStyle>> {
  const styles = new Map<string, TextStyle>();
  for (const style of await api.getLocalTextStylesAsync()) {
    if (!styles.has(style.name)) styles.set(style.name, style);
  }
  return styles;
}

const fontKey = ({ family, style }: FontName) => `${family}\n${style}`;
const wantedFont = ({ family, weight }: DesiredTextStyle): FontName => ({ family, style: weight });

export async function planTextStyles(
  api: TextPort,
  desired: DesiredTextStyle[],
  fonts: readonly FontName[],
  variables: Variables,
  usable: (key: string) => boolean,
): Promise<TextStylePlan> {
  const styles = await readStyles(api);
  const available = new Set(fonts.map(fontKey));
  const plan: TextStylePlan = { created: [], changed: [], missing: [], unchanged: 0 };
  for (const wanted of desired) {
    const { name, role, family, weight } = wanted;
    const style = styles.get(name);
    if (!available.has(fontKey(wantedFont(wanted)))) plan.missing.push({ name, role, family, weight });
    else if (!style) plan.created.push(name);
    else {
      const fields = differingFields(style, wanted, variables, usable);
      if (fields.length) plan.changed.push({ name, fields });
      else plan.unchanged++;
    }
  }
  return plan;
}

function write(
  style: TextStyle,
  wanted: DesiredTextStyle,
  fields: TextStyleField[],
  variables: Variables,
): void {
  const needs = (field: TextStyleField) => fields.includes(field);
  const bindable = (Object.keys(FIGMA_FIELD) as (keyof typeof FIGMA_FIELD)[]).filter((field) =>
    // Family and weight make one font, so they are written together.
    field === "family" || field === "weight" ? needs("family") || needs("weight") : needs(field),
  );
  // A bound field has to be let go before its own value can change.
  for (const field of bindable) {
    if (style.boundVariables?.[FIGMA_FIELD[field]]) style.setBoundVariable(FIGMA_FIELD[field], null);
  }
  if (bindable.includes("family")) style.fontName = wantedFont(wanted);
  if (needs("fontSize")) style.fontSize = wanted.fontSize;
  if (needs("lineHeight")) style.lineHeight = { unit: "PIXELS", value: wanted.lineHeight };
  if (needs("letterSpacing")) style.letterSpacing = { unit: "PERCENT", value: wanted.letterSpacing };
  if (needs("textCase")) style.textCase = wanted.textCase;
  if (needs("description")) style.description = wanted.description!;
  for (const field of bindable) {
    const variable = variables.get(wanted.bindings[field]);
    if (variable) style.setBoundVariable(FIGMA_FIELD[field], variable);
  }
}

/**
 * Applies the text styles around `syncVariables`. Fonts are loaded first, since
 * changing a font variable changes the styles bound to it.
 */
export async function applyTextStyles(
  api: TextPort,
  desired: DesiredTextStyle[],
  fonts: readonly FontName[],
  syncVariables: () => Promise<SyncResult>,
): Promise<SyncResult> {
  const styles = await readStyles(api);
  const available = new Set(fonts.map(fontKey));
  const failures: SyncResult["failures"] = [];
  const fail = (name: string, error: unknown) =>
    void failures.push({
      collection: "Text styles",
      name,
      message: error instanceof Error ? error.message : String(error),
    });

  // A style's current font may be one this computer doesn't have.
  const current = desired.flatMap(({ name }) => styles.get(name)?.fontName ?? []);
  await Promise.allSettled(current.map((font) => api.loadFontAsync(font)));

  const ready: DesiredTextStyle[] = [];
  for (const wanted of desired) {
    if (available.has(fontKey(wantedFont(wanted)))) {
      try {
        await api.loadFontAsync(wantedFont(wanted));
        ready.push(wanted);
        continue;
      } catch (error) {
        fail(wanted.name, error);
      }
    }
    // Left unchanged, so it must not follow its variables to the new font.
    const style = styles.get(wanted.name);
    const raw = style && hasRawValue(style, wanted);
    if (!style || (raw!.family && raw!.weight)) continue;
    try {
      for (const field of ["fontFamily", "fontStyle"] as const) {
        if (style.boundVariables?.[field]) style.setBoundVariable(field, null);
      }
    } catch (error) {
      fail(wanted.name, error);
    }
  }

  const result = await syncVariables();

  for (const wanted of ready) {
    try {
      let style = styles.get(wanted.name);
      if (!style) {
        style = api.createTextStyle();
        style.name = wanted.name;
      }
      const usable = (key: string) => result.variables.has(key);
      const fields = differingFields(style, wanted, result.variables, usable);
      if (fields.length) write(style, wanted, fields, result.variables);
    } catch (error) {
      fail(wanted.name, error);
    }
  }
  return { ...result, failures: [...result.failures, ...failures] };
}
