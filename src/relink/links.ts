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
  | { kind: "mode"; id: string; modeId: string };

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
>;
const SEGMENT_FIELDS = [
  "fontName",
  "fills",
  "textStyleId",
  "fillStyleId",
  "boundVariables",
  "textStyleOverrides",
  "textDecoration",
] as const;

const isAlias = (value: unknown): value is VariableAlias =>
  typeof value === "object" && value !== null && (value as VariableAlias).type === "VARIABLE_ALIAS";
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

function segmentLinks(port: BindPort, node: TextNode, segment: Segment): Link[] {
  const { start, end, fontName, fills, textStyleId, fillStyleId } = segment;
  const read = () =>
    (node.getStyledTextSegments([...SEGMENT_FIELDS]) as Segment[]).find(
      (now) => now.start <= start && now.end >= end,
    )!.fills;
  const links: Link[] = fillStyleId
    ? [{ kind: "style", id: fillStyleId }]
    : paintLinks(port, fills, read, (paints) => node.setRangeFills(start, end, paints));

  // A text style owns everything below. Binding one part would detach it.
  if (textStyleId) {
    const overrides = new Set(segment.textStyleOverrides.map(({ type }) => type));
    const move = async (to: TextStyle) => {
      const { family } = to.fontName;
      await port.text.loadFontAsync({ family });
      await node.setRangeTextStyleIdAsync(start, end, to.id);
      // Words made bold, italic or underlined by hand stay that way.
      if (overrides.has("SEMANTIC_WEIGHT") || overrides.has("SEMANTIC_ITALIC")) {
        const own = { family, style: fontName.style };
        await port.text.loadFontAsync(own);
        node.setRangeFontName(start, end, own);
      }
      if (overrides.has("TEXT_DECORATION")) {
        node.setRangeTextDecoration(start, end, segment.textDecoration);
      }
    };
    return [...links, { kind: "textStyle", id: textStyleId, move }];
  }
  for (const [name, bound] of Object.entries(segment.boundVariables ?? {})) {
    if (!isAlias(bound)) continue;
    const field = name as VariableBindableTextField;
    const move = async (to: Variable) => {
      if (field === "fontFamily") {
        await port.text.loadFontAsync({ family: String(to.resolveForConsumer(node).value) });
      }
      node.setRangeBoundVariable(start, end, field, to);
    };
    links.push({ kind: "variable", id: bound.id, move });
  }
  return links;
}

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

  // Lists, such as fills, are read from the properties themselves further down.
  for (const [field, bound] of Object.entries(node.boundVariables ?? {})) {
    if (!isAlias(bound)) continue;
    const move = (to: Variable) => node.setBoundVariable(field as VariableBindableNodeField, to);
    links.push({ kind: "variable", id: bound.id, move });
  }

  // Where a style is set it owns the property, and the variables behind it.
  const owned = (styleId: string | symbol | undefined): boolean => {
    if (typeof styleId !== "string" || !styleId) return false;
    links.push({ kind: "style", id: styleId });
    return true;
  };
  const segments =
    node.type === "TEXT" ? (node.getStyledTextSegments([...SEGMENT_FIELDS]) as Segment[]) : [];
  for (const segment of segments) links.push(...segmentLinks(port, node as TextNode, segment));
  if (!segments.length && "fills" in node && Array.isArray(node.fills) && !owned(node.fillStyleId)) {
    const read = () => node.fills as readonly Paint[];
    links.push(...paintLinks(port, read(), read, (paints) => (node.fills = paints)));
  }
  if ("strokes" in node && node.strokes.length && !owned(node.strokeStyleId)) {
    const read = () => node.strokes;
    links.push(...paintLinks(port, read(), read, (paints) => (node.strokes = paints)));
  }
  if ("effects" in node && node.effects.length && !owned(node.effectStyleId)) {
    const move = (i: number, field: string, to: Variable) => {
      const bind = port.variables.setBoundVariableForEffect;
      const next = bind(node.effects[i]!, field as VariableBindableEffectField, to);
      node.effects = replaceAt(node.effects, i, next);
    };
    links.push(...partLinks(node.effects, move));
  }
  if ("layoutGrids" in node && node.layoutGrids.length && !owned(node.gridStyleId)) {
    const move = (i: number, field: string, to: Variable) => {
      const bind = port.variables.setBoundVariableForLayoutGrid;
      const next = bind(node.layoutGrids[i]!, field as VariableBindableLayoutGridField, to);
      node.layoutGrids = replaceAt(node.layoutGrids, i, next);
    };
    links.push(...partLinks(node.layoutGrids, move));
  }
  return links;
}
