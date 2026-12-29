import { messageOf, type SyncResult } from "./apply";
import type { DesiredTextStyle, FontRole } from "./desired";

/** The parts of Figma the text styles need. */
export type TextPort = {
  listAvailableFontsAsync: () => Promise<{ fontName: FontName }[]>;
  loadFontAsync: (font: FontNameInput) => Promise<void>;
  getLocalTextStylesAsync: () => Promise<TextStyle[]>;
  createTextStyle: () => TextStyle;
  moveLocalTextStyleAfter: (target: TextStyle, reference: TextStyle | null) => void;
};

export type TextStyleField =
  | keyof DesiredTextStyle["bindings"]
  | "letterSpacing"
  | "textCase"
  | "description";

export type TextStylePlan = {
  created: string[];
  /** `renamedFrom` is the name in the file, when that is one we have since changed. */
  changed: { name: string; renamedFrom?: string; fields: TextStyleField[] }[];
  /** Left unchanged: the chosen font has no such weight, or isn't installed. */
  missing: { name: string; role: FontRole; family: string; weight: string }[];
  /** Folders whose styles are out of order in Figma's list. "" is the top level. */
  reordered: string[];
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

type Bindable = keyof typeof FIGMA_FIELD;
const BINDABLE = Object.keys(FIGMA_FIELD) as Bindable[];

function unbind(style: TextStyle, field: Bindable): void {
  if (style.boundVariables?.[FIGMA_FIELD[field]]) style.setBoundVariable(FIGMA_FIELD[field], null);
}

const close = (a: number, b: number) => Math.abs(a - b) < 0.0001;

const sameLineHeight = (height: LineHeight, wanted: DesiredTextStyle["lineHeight"]): boolean =>
  height.unit === wanted.unit && close(height.value, wanted.value);

const hasRawValue = (style: TextStyle, wanted: DesiredTextStyle): Record<TextStyleField, boolean> => ({
  family: style.fontName.family === wanted.family,
  weight: style.fontName.style === wanted.weight,
  fontSize: close(style.fontSize, wanted.fontSize),
  lineHeight: sameLineHeight(style.lineHeight, wanted.lineHeight),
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
    const key = field in wanted.bindings && wanted.bindings[field as Bindable];
    if (!key) return !raw[field];
    const boundId = style.boundVariables?.[FIGMA_FIELD[field as Bindable]]?.id;
    return usable(key) ? !boundId || boundId !== variables.get(key)?.id : !!boundId || !raw[field];
  });
}

/** Styles we have renamed. They are renamed in the file too, so text using them stays linked. */
const RENAMED: ReadonlyMap<string, string> = new Map([["Display", "Display/LG"]]);

/** The names to look for in this file, best first. */
export function styleNamesHere(name: string): string[] {
  const today = RENAMED.get(name);
  return today ? [name, today] : [name];
}

/**
 * By name. Figma allows two styles with one name; the first is ours. A style
 * still under an earlier name is listed under today's, unless the file has both.
 */
export async function readStyles(
  api: Pick<TextPort, "getLocalTextStylesAsync">,
): Promise<Map<string, TextStyle>> {
  const styles = new Map<string, TextStyle>();
  for (const style of await api.getLocalTextStylesAsync()) {
    if (!styles.has(style.name)) styles.set(style.name, style);
  }
  for (const [from, to] of RENAMED) {
    const earlier = styles.get(from);
    if (!earlier || styles.has(to)) continue;
    styles.delete(from);
    styles.set(to, earlier);
  }
  return styles;
}

/**
 * Our styles in each folder that lists them out of order, in the order they
 * should have. Figma can only order styles within one folder, and adds new ones last.
 */
function outOfOrder(
  desired: readonly DesiredTextStyle[],
  styles: ReadonlyMap<string, TextStyle>,
): Map<string, TextStyle[]> {
  const listed = [...styles.values()];
  // The map lists a style found under an earlier name last, so it is left out until renamed.
  const folders = new Map<string, TextStyle[]>();
  for (const { name } of desired) {
    const style = styles.get(name);
    const folder = name.slice(0, Math.max(0, name.lastIndexOf("/")));
    if (style?.name === name) folders.set(folder, [...(folders.get(folder) ?? []), style]);
  }
  for (const [folder, wanted] of folders) {
    const places = wanted.map((style) => listed.indexOf(style));
    if (places.every((place, i) => i === 0 || place > places[i - 1]!)) folders.delete(folder);
  }
  return folders;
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
  const plan: TextStylePlan = {
    created: [],
    changed: [],
    missing: [],
    reordered: [...outOfOrder(desired, styles).keys()],
    unchanged: 0,
  };
  for (const wanted of desired) {
    const { name, role, family, weight } = wanted;
    const style = styles.get(name);
    if (!available.has(fontKey(wantedFont(wanted)))) plan.missing.push({ name, role, family, weight });
    else if (!style) plan.created.push(name);
    else {
      const fields = differingFields(style, wanted, variables, usable);
      const renamed = style.name !== name && { renamedFrom: style.name };
      if (renamed || fields.length) plan.changed.push({ name, ...renamed, fields });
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
  const bindable = BINDABLE.filter((field) =>
    // Family and weight make one font, so they are written together.
    field === "family" || field === "weight" ? needs("family") || needs("weight") : needs(field),
  );
  // A bound field has to be let go before its own value can change.
  for (const field of bindable) unbind(style, field);
  if (bindable.includes("family")) style.fontName = wantedFont(wanted);
  if (needs("fontSize")) style.fontSize = wanted.fontSize;
  if (needs("lineHeight")) style.lineHeight = wanted.lineHeight;
  if (needs("letterSpacing")) style.letterSpacing = { unit: "PERCENT", value: wanted.letterSpacing };
  if (needs("textCase")) style.textCase = wanted.textCase;
  if (needs("description")) style.description = wanted.description!;
  for (const field of bindable) {
    const key = wanted.bindings[field];
    const variable = key && variables.get(key);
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
      message: messageOf(error),
    });

  // A style's current font may be one this computer doesn't have.
  const current = desired.flatMap(({ name }) => styles.get(name)?.fontName ?? []);
  // Whole families, since a designer's own layers may use other weights of them.
  const families = new Set([...current, ...desired].map(({ family }) => family));
  await Promise.allSettled([...families].map((family) => api.loadFontAsync({ family })));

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
    // Left unchanged, so it must not follow its variables to their new values.
    const style = styles.get(wanted.name);
    if (!style) continue;
    const same = hasRawValue(style, wanted);
    const sameFont = same.family && same.weight;
    try {
      for (const field of BINDABLE) {
        const keeps = field === "family" || field === "weight" ? sameFont : same[field];
        if (!keeps) unbind(style, field);
      }
    } catch (error) {
      fail(wanted.name, error);
    }
  }

  const result = await syncVariables();

  for (const wanted of ready) {
    try {
      const style = styles.get(wanted.name) ?? api.createTextStyle();
      if (style.name !== wanted.name) style.name = wanted.name;
      const usable = (key: string) => result.variables.has(key);
      const fields = differingFields(style, wanted, result.variables, usable);
      if (fields.length) write(style, wanted, fields, result.variables);
    } catch (error) {
      fail(wanted.name, error);
    }
  }

  // Read again, since new styles have been added.
  for (const [folder, wanted] of outOfOrder(desired, await readStyles(api))) {
    try {
      wanted.forEach((style, i) => {
        if (i > 0) api.moveLocalTextStyleAfter(style, wanted[i - 1]!);
      });
    } catch (error) {
      fail(folder || "Text styles", error);
    }
  }
  return { ...result, failures: [...result.failures, ...failures] };
}
