import type { RelinkPort } from "../../src/relink/relink";
import { FakeText } from "./fake-text";
import { FakeVariables } from "./fake-variables";

export const alias = (variable: Variable): VariableAlias => ({ type: "VARIABLE_ALIAS", id: variable.id });
export const solid = (variable?: Variable): SolidPaint => ({
  type: "SOLID",
  color: { r: 0, g: 0, b: 0 },
  ...(variable && { boundVariables: { color: alias(variable) } }),
});

export type Run = {
  characters: string;
  fontName?: FontName;
  fills?: Paint[];
  textStyleId?: string;
  fillStyleId?: string;
  boundVariables?: Record<string, VariableAlias>;
  textStyleOverrides?: TextStyleOverrideType[];
};

/** Two files: `old`, where the frames come from, and `here`, with a page to paste into. */
export class FakePage {
  writes = 0;
  /** In case Figma lets go of a text style when the font under it changes. */
  fontDetachesStyle = false;
  refuse: string[] = [];
  readonly old = new FakeVariables({ idPrefix: "old-" });
  readonly here: FakeVariables;
  readonly text: FakeText;
  readonly oldText = new FakeText(this.old);
  readonly foreignStyles = new Map<string, { name: string; remote: boolean; type: string }>();
  readonly page = {
    type: "PAGE",
    name: "Page",
    children: [] as SceneNode[],
    selection: [] as SceneNode[],
    ...this.modes("Page"),
  };

  constructor(here = new FakeVariables()) {
    this.here = here;
    this.text = new FakeText(here);
  }

  private modes(name: string) {
    const explicit: Record<string, string> = {};
    return {
      explicitVariableModes: explicit,
      setExplicitVariableModeForCollection: (collection: VariableCollection, modeId: string) => {
        this.write(name);
        if (!collection.modes.some((mode) => mode.modeId === modeId)) throw new Error("no such mode");
        explicit[collection.id] = modeId;
      },
    };
  }

  private write(name: string): void {
    if (this.refuse.includes(name)) throw new Error("in set: refused");
    this.writes++;
  }

  /** A layer whose plain properties can be given; colours and bindings are live. */
  layer(type: string, props: Record<string, unknown> = {}): SceneNode {
    const name = String(props.name ?? type);
    const bound = { ...(props.boundVariables as Record<string, unknown>) };
    const write = () => this.write(name);
    const live: Record<string, unknown> = { fills: [], strokes: [], effects: [], layoutGrids: [], ...props };
    const node = {
      type,
      name,
      id: `layer:${Math.random()}`,
      ...this.modes(name),
      setBoundVariable: (field: string, variable: Variable) => {
        write();
        bound[field] = alias(variable);
      },
    };
    for (const key of Object.keys(live)) {
      if (key === "name" || key === "boundVariables" || key === "modes") continue;
      // Setting a property by hand lets go of the style that owned it.
      const style = { fills: "fillStyleId", strokes: "strokeStyleId", effects: "effectStyleId" }[key];
      Object.defineProperty(node, key, {
        enumerable: true,
        configurable: true,
        get: () => live[key],
        set: (next: unknown) => {
          write();
          live[key] = next;
          if (style && live[style]) live[style] = "";
        },
      });
    }
    Object.defineProperty(node, "boundVariables", { get: () => ({ ...bound }) });
    Object.assign(node.explicitVariableModes, props.modes);
    if (type === "COMPONENT") {
      Object.assign(node, {
        getInstancesAsync: async () => {
          const mains = [...this.instances].map(async (copy) =>
            (await (copy as InstanceNode).getMainComponentAsync()) === (node as unknown) ? copy : null,
          );
          return (await Promise.all(mains)).filter((copy) => copy !== null);
        },
      });
    }
    return node as unknown as SceneNode;
  }

  textLayer(runs: Run[], name = "Text", type = "TEXT"): TextNode {
    const segments = runs.map((run) => ({
      fontName: { family: "Inter", style: "Regular" },
      fills: [] as Paint[],
      textStyleId: "",
      fillStyleId: "",
      boundVariables: {} as Record<string, VariableAlias>,
      textStyleOverrides: [] as TextStyleOverrideType[],
      textDecoration: "NONE",
      ...run,
      start: 0,
      end: 0,
    }));
    let at = 0;
    for (const segment of segments) {
      segment.start = at;
      segment.end = at += segment.characters.length;
    }
    const inRange = (start: number, end: number) => {
      const found = segments.filter((segment) => segment.start === start && segment.end === end);
      if (!found.length) throw new Error(`no run from ${start} to ${end}`);
      return found[0]!;
    };
    const needFont = (font: FontName) => {
      if (!this.text.isLoaded(font)) throw new Error(`unloaded font ${font.family} ${font.style}`);
    };
    const node = this.layer(type, { name });
    return Object.assign(node, {
      getStyledTextSegments: () => segments.map((segment) => ({ ...segment })),
      getRangeTextStyleId: (start: number, end: number) => inRange(start, end).textStyleId,
      setRangeFills: (start: number, end: number, fills: Paint[]) => {
        const run = inRange(start, end);
        needFont(run.fontName);
        this.write(name);
        run.fills = fills;
        run.fillStyleId = "";
      },
      setRangeBoundVariable: (start: number, end: number, field: string, variable: Variable) => {
        const run = inRange(start, end);
        needFont(run.fontName);
        this.write(name);
        if (field === "fontFamily") {
          const family = String(variable.resolveForConsumer(node).value);
          needFont({ ...run.fontName, family });
          run.fontName = { ...run.fontName, family };
        }
        run.boundVariables = { ...run.boundVariables, [field]: alias(variable) };
        run.textStyleId = "";
      },
      setRangeTextStyleIdAsync: async (start: number, end: number, id: string) => {
        const style = this.text.styles.find((candidate) => candidate.id === id)!;
        needFont(style.fontName);
        this.write(name);
        // The style takes over, bold words included.
        Object.assign(inRange(start, end), {
          textStyleId: id,
          fontName: style.fontName,
          textDecoration: "NONE",
          textDecorationColor: null,
        });
      },
      setRangeFontName: (start: number, end: number, fontName: FontName) => {
        needFont(fontName);
        this.write(name);
        inRange(start, end).fontName = fontName;
        if (this.fontDetachesStyle) inRange(start, end).textStyleId = "";
      },
      setRangeTextDecorationColor: (start: number, end: number, value: TextDecorationColor) => {
        this.write(name);
        Object.assign(inRange(start, end), { textDecorationColor: value });
      },
      setRangeTextDecoration: (start: number, end: number, textDecoration: TextDecoration) => {
        this.write(name);
        inRange(start, end).textDecoration = textDecoration;
      },
    }) as unknown as TextNode;
  }

  instance(main: SceneNode | null, children: SceneNode[], name = "Copy"): SceneNode {
    return Object.assign(this.layer("INSTANCE", { name, children }), {
      getMainComponentAsync: async () => main,
    });
  }

  /** Gives every layer its parent, as Figma does. */
  private adopt(parent: object, children: readonly SceneNode[]): void {
    for (const child of children) {
      Object.defineProperty(child, "parent", { value: parent, configurable: true });
      if (child.type === "INSTANCE") this.instances.add(child);
      if ("children" in child) this.adopt(child, child.children);
    }
  }
  private readonly instances = new Set<SceneNode>();

  port(): RelinkPort {
    const { here, old, text, oldText, foreignStyles } = this;
    const bind = (target: object, field: string, variable: Variable | null) => ({
      ...target,
      boundVariables: {
        ...(target as { boundVariables?: object }).boundVariables,
        [field]: alias(variable!),
      },
    });
    const find = <T extends { id: string }>(mine: T[], theirs: T[], id: string) =>
      [...mine, ...theirs].find((item) => item.id === id) ?? null;
    return {
      variables: {
        getLocalVariableCollectionsAsync: here.getLocalVariableCollectionsAsync,
        getLocalVariablesAsync: here.getLocalVariablesAsync,
        getVariableByIdAsync: async (id: string) => find(here.variables, old.variables, id),
        getVariableCollectionByIdAsync: async (id: string) => find(here.collections, old.collections, id),
        setBoundVariableForPaint: bind,
        setBoundVariableForEffect: bind,
        setBoundVariableForLayoutGrid: bind,
      } as unknown as RelinkPort["variables"],
      text,
      styles: {
        getStyleByIdAsync: async (id: string) =>
          (text.styles.find((style) => style.id === id) ??
            foreignStyles.get(id) ??
            (id.startsWith("old-")
              ? { ...pick(oldText.styles.find((style) => `old-${style.id}` === id)!), remote: true }
              : null)) as BaseStyle | null,
      },
      page: () => {
        this.adopt(this.page, this.page.children);
        return this.page as unknown as PageNode;
      },
    };
  }
}

const pick = ({ name, type }: TextStyle) => ({ name, type });
