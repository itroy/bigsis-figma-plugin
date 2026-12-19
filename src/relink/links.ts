/** The parts of Figma that change a link. */
export type BindPort = {
  variables: Pick<
    VariablesAPI,
    "setBoundVariableForPaint" | "setBoundVariableForEffect" | "setBoundVariableForLayoutGrid"
  >;
  text: { loadFontAsync: (font: FontNameInput) => Promise<void> };
};

/** One link on one layer. `move` points it at something else and touches nothing more. */
export type Link =
  | { kind: "variable"; id: string; move: (to: Variable) => void | Promise<void> }
  | { kind: "textStyle"; id: string; move: (to: TextStyle) => Promise<void> }
  /** Styles Big Sis has none of: colour, effect and grid styles. */
  | { kind: "style"; id: string }
  | { kind: "mode"; id: string; modeId: string }
  /** A variable somewhere the plugin can't change, so it can only be listed. */
  | { kind: "stuck"; id: string };

/** Text, on a path or not. */
type AnyText = TextNode | TextPathNode;

type Segment = Pick<
  StyledTextSegment,
  | "start"
  | "end"
  | "fontName"
  | "fills"
  | "textStyleId"
  | "fillStyleId"
  | "boundVariables"
  | "textStyleOverrides"
  | "textDecoration"
  | "textDecorationStyle"
  | "textDecorationOffset"
  | "textDecorationThickness"
  | "textDecorationColor"
  | "textDecorationSkipInk"
  | "hyperlink"
>;
const SEGMENT_FIELDS = [
  "fontName",
  "fills",
  "textStyleId",
  "fillStyleId",
  "boundVariables",
  "textStyleOverrides",
  "textDecoration",
  "textDecorationStyle",
  "textDecorationOffset",
  "textDecorationThickness",
  "textDecorationColor",
  "textDecorationSkipInk",
  "hyperlink",
] as const;
const segmentsOf = (node: AnyText) => node.getStyledTextSegments([...SEGMENT_FIELDS]) as Segment[];

const isAlias = (value: unknown): value is VariableAlias =>
  typeof value === "object" && value !== null && (value as VariableAlias).type === "VARIABLE_ALIAS";
/** Every variable ID anywhere inside a value. */
function idsIn(value: unknown, found: string[] = []): string[] {
  if (isAlias(value)) found.push(value.id);
  else if (typeof value === "object" && value !== null) {
    for (const inner of Object.values(value)) idsIn(inner, found);
  }
  return found;
}
const replaceAt = <T>(list: readonly T[], index: number, item: T): T[] =>
  list.map((old, i) => (i === index ? item : old));

/** `read` and `write` go back to the layer each time, so earlier moves are kept. */
function paintLinks(
  port: BindPort,
  paints: readonly Paint[],
  read: () => readonly Paint[],
  write: (paints: Paint[]) => void,
): Link[] {
  const change = (index: number, next: (paint: Paint) => Paint) =>
    write(replaceAt(read(), index, next(read()[index]!)));
  return paints.flatMap((paint, i): Link[] => {
    if (paint.type === "SOLID") {
      const bound = paint.boundVariables?.color;
      if (!bound) return [];
      const move = (to: Variable) =>
        change(i, (now) => port.variables.setBoundVariableForPaint(now as SolidPaint, "color", to));
      return [{ kind: "variable", id: bound.id, move }];
    }
    if (!("gradientStops" in paint)) return [];
    return paint.gradientStops.flatMap((stop, j): Link[] => {
      const bound = stop.boundVariables?.color;
      if (!bound) return [];
      const move = (to: Variable) =>
        change(i, (now) => {
          const { gradientStops } = now as GradientPaint;
          const color: VariableAlias = { type: "VARIABLE_ALIAS", id: to.id };
          const next = { ...gradientStops[j]!, boundVariables: { color } };
          return { ...(now as GradientPaint), gradientStops: replaceAt(gradientStops, j, next) };
        });
      return [{ kind: "variable", id: bound.id, move }];
    });
  });
}

/** Links on the parts of a list of effects or grids. */
function partLinks<T extends Effect | LayoutGrid>(
  parts: readonly T[],
  move: (index: number, field: string, to: Variable) => void,
): Link[] {
  return parts.flatMap((part, i) =>
    Object.entries(("boundVariables" in part && part.boundVariables) || {}).flatMap(([field, bound]): Link[] =>
      isAlias(bound) ? [{ kind: "variable", id: bound.id, move: (to) => move(i, field, to) }] : [],
    ),
  );
}

/** Puts back what was changed by hand on top of a text style, where the new style undid it. */
function restore(node: AnyText, before: Segment): void {
  const { start, end, textStyleOverrides } = before;
  const overrides = new Set(textStyleOverrides.map(({ type }) => type));
  const now = segmentsOf(node).find((segment) => segment.start <= start && segment.end >= end);
  const put = <K extends keyof Segment>(
    field: K,
    set: (start: number, end: number, value: NonNullable<Segment[K]>) => void,
  ) => {
    const value = before[field];
    if (value === null || value === undefined) return;
    if (JSON.stringify(now?.[field]) !== JSON.stringify(value)) set.call(node, start, end, value);
  };
  if (overrides.has("SEMANTIC_WEIGHT") || overrides.has("SEMANTIC_ITALIC")) {
    const own = { family: now?.fontName.family ?? before.fontName.family, style: before.fontName.style };
    if (now?.fontName.style !== own.style) node.setRangeFontName(start, end, own);
  }
  if (overrides.has("TEXT_DECORATION") && "setRangeTextDecoration" in node) {
    put("textDecoration", node.setRangeTextDecoration);
    put("textDecorationStyle", node.setRangeTextDecorationStyle);
    put("textDecorationOffset", node.setRangeTextDecorationOffset);
    put("textDecorationThickness", node.setRangeTextDecorationThickness);
    put("textDecorationColor", node.setRangeTextDecorationColor);
    put("textDecorationSkipInk", node.setRangeTextDecorationSkipInk);
  }
  if (overrides.has("HYPERLINK")) put("hyperlink", node.setRangeHyperlink);
}

/** Binding a family changes the font, and Figma wants that loaded first. */
async function loadFamily(port: BindPort, node: SceneNode, field: string, to: Variable): Promise<void> {
  if (field !== "fontFamily") return;
  await port.text.loadFontAsync({ family: String(to.resolveForConsumer(node).value) });
}

function segmentLinks(port: BindPort, node: AnyText, segment: Segment): Link[] {
  const { start, end, fontName, fills, textStyleId, fillStyleId } = segment;
  const read = () =>
    segmentsOf(node).find((now) => now.start <= start && now.end >= end)!.fills;
  const links: Link[] = fillStyleId
    ? [{ kind: "style", id: fillStyleId }]
    : paintLinks(port, fills, read, (paints) => node.setRangeFills(start, end, paints));

  // A text style owns everything below. Binding one part would detach it.
  if (textStyleId) {
    const keepsWeight = segment.textStyleOverrides.some(
      ({ type }) => type === "SEMANTIC_WEIGHT" || type === "SEMANTIC_ITALIC",
    );
    const move = async (to: TextStyle) => {
      const { family } = to.fontName;
      await port.text.loadFontAsync({ family });
      // Fails before anything changes if the new font has no such weight.
      if (keepsWeight) await port.text.loadFontAsync({ family, style: fontName.style });
      await node.setRangeTextStyleIdAsync(start, end, to.id);
      restore(node, segment);
      if (node.getRangeTextStyleId(start, end) !== to.id) {
        throw new Error(`characters ${start} to ${end} kept their look but lost their text style`);
      }
    };
    return [...links, { kind: "textStyle", id: textStyleId, move }];
  }
  for (const [name, bound] of Object.entries(segment.boundVariables ?? {})) {
    if (!isAlias(bound)) continue;
    const move = async (to: Variable) => {
      await loadFamily(port, node, name, to);
      node.setRangeBoundVariable(start, end, name as VariableBindableTextField, to);
    };
    links.push({ kind: "variable", id: bound.id, move });
  }
  return links;
}

/** Text with nothing typed in it has no ranges, only settings of its own. */
function emptyTextLinks(port: BindPort, node: AnyText): Link[] {
  const { textStyleId } = node;
  if (typeof textStyleId === "string" && textStyleId) {
    const move = async (to: TextStyle) => {
      await port.text.loadFontAsync({ family: to.fontName.family });
      await node.setTextStyleIdAsync(to.id);
    };
    return [{ kind: "textStyle", id: textStyleId, move }];
  }
  return Object.entries(node.boundVariables ?? {}).flatMap(([field, bound]): Link[] => {
    const first: unknown = Array.isArray(bound) && !PAINT_LISTS.has(field) && bound[0];
    if (!isAlias(first)) return [];
    const move = async (to: Variable) => {
      await loadFamily(port, node, field, to);
      node.setBoundVariable(field as VariableBindableTextField, to);
    };
    return [{ kind: "variable", id: first.id, move }];
  });
}

/** The lists in `boundVariables` that aren't text settings. */
const PAINT_LISTS = new Set(["fills", "strokes", "effects", "layoutGrids", "textRangeFills"]);

function modeLinks(node: SceneNode | PageNode): Link[] {
  return Object.entries(node.explicitVariableModes ?? {}).map(([id, modeId]) => ({
    kind: "mode",
    id,
    modeId,
  }));
}

/** Every link on the layer itself, not on the layers inside it. */
export function findLinks(port: BindPort, node: SceneNode | PageNode): Link[] {
  const links = modeLinks(node);
  if (node.type === "PAGE") return links;

  const bindings: Record<string, unknown> = { ...node.boundVariables };
  for (const [field, bound] of Object.entries(bindings)) {
    if (!isAlias(bound)) continue;
    const move = (to: Variable) => node.setBoundVariable(field as VariableBindableNodeField, to);
    links.push({ kind: "variable", id: bound.id, move });
  }

  // Where a style is set it owns the property, and the variables behind it.
  const styled = new Set<string>();
  const owned = (field: string, styleId: string | symbol | undefined): boolean => {
    if (typeof styleId !== "string" || !styleId) return false;
    links.push({ kind: "style", id: styleId });
    styled.add(field);
    return true;
  };
  const lists: unknown[] = [];

  const isText = node.type === "TEXT" || node.type === "TEXT_PATH";
  const segments = isText ? segmentsOf(node) : [];
  for (const segment of segments) links.push(...segmentLinks(port, node as AnyText, segment));
  if (segments.some(({ fillStyleId }) => fillStyleId)) styled.add("fills").add("textRangeFills");
  if (isText && !segments.length) links.push(...emptyTextLinks(port, node));
  if (isText && (segments.some(({ textStyleId }) => textStyleId) || node.textStyleId)) {
    for (const field of Object.keys(bindings)) if (!PAINT_LISTS.has(field)) styled.add(field);
  }

  if (!segments.length && "fills" in node) {
    const fills = node.fills as readonly Paint[] | symbol;
    if (Array.isArray(fills) && !owned("fills", node.fillStyleId)) {
      lists.push(fills);
      const read = () => node.fills as readonly Paint[];
      links.push(...paintLinks(port, fills, read, (paints) => (node.fills = paints)));
    }
  }
  if ("strokes" in node && !owned("strokes", node.strokeStyleId)) {
    const { strokes } = node;
    lists.push(strokes);
    links.push(...paintLinks(port, strokes, () => node.strokes, (paints) => (node.strokes = paints)));
  }
  if ("effects" in node && !owned("effects", node.effectStyleId)) {
    const { effects } = node;
    lists.push(effects);
    const move = (i: number, field: string, to: Variable) => {
      const key = field as VariableBindableEffectField;
      const now = node.effects;
      node.effects = replaceAt(now, i, port.variables.setBoundVariableForEffect(now[i]!, key, to));
    };
    links.push(...partLinks(effects, move));
  }
  if ("layoutGrids" in node && !owned("layoutGrids", node.gridStyleId)) {
    const { layoutGrids } = node;
    lists.push(layoutGrids);
    const move = (i: number, field: string, to: Variable) => {
      const key = field as VariableBindableLayoutGridField;
      const now = node.layoutGrids;
      node.layoutGrids = replaceAt(now, i, port.variables.setBoundVariableForLayoutGrid(now[i]!, key, to));
    };
    links.push(...partLinks(layoutGrids, move));
  }

  // Whatever Figma says is bound but nothing above can move, such as shader
  // settings and vectors with several fills. Listed, so it isn't missed quietly.
  const found = new Set(links.map(({ id }) => id));
  const rest = Object.entries(bindings).flatMap(([field, bound]) => (styled.has(field) ? [] : idsIn(bound)));
  const all = new Set([...rest, ...idsIn(lists), ...idsIn(propertyDefaults(node))]);
  for (const id of all) if (!found.has(id)) links.push({ kind: "stuck", id });
  return links;
}

/** Variables used as the default of a component's own properties. */
function propertyDefaults(node: SceneNode): unknown {
  if (node.type !== "COMPONENT" && node.type !== "COMPONENT_SET") return undefined;
  // Figma throws for a variant, whose properties are on its set.
  if (node.parent?.type === "COMPONENT_SET") return undefined;
  return node.componentPropertyDefinitions;
}
