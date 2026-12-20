import type { TextPort } from "../../src/sync/text-styles";
import type { FakeVariables } from "./fake-variables";

const FAMILIES: Record<string, string[]> = {
  Inter: ["Regular", "Medium", "Bold"],
  "JetBrains Mono": ["Regular", "Medium", "Bold"],
  Roboto: ["Regular", "Medium", "Bold"],
  "Regular Only": ["Regular"],
};
const FIELD_TYPES: Record<string, VariableResolvedDataType> = {
  fontFamily: "STRING",
  fontStyle: "STRING",
  fontSize: "FLOAT",
  lineHeight: "FLOAT",
};

type Bindable = "fontFamily" | "fontStyle" | "fontSize" | "lineHeight";

/**
 * Stands in for Figma's text styles and fonts. A bound field follows its
 * variable, can't be typed over, and nothing changes before its font is loaded.
 */
export class FakeText implements TextPort {
  writes = 0;
  readonly styles: TextStyle[] = [];
  /** Style names that throw when written. */
  refuse: string[] = [];
  readonly fonts: FontName[] = Object.entries(FAMILIES).flatMap(([family, styles]) =>
    styles.map((style) => ({ family, style })),
  );
  private loaded = new Set<string>();
  private variables: FakeVariables;

  constructor(variables: FakeVariables) {
    this.variables = variables;
  }

  listAvailableFontsAsync = async () => this.fonts.map((fontName) => ({ fontName }));
  getLocalTextStylesAsync = async () => [...this.styles];

  /** Fonts that are listed but won't load, as "Family/Style". */
  broken: string[] = [];

  loadFontAsync = async (font: FontNameInput) => {
    const found = this.fonts.filter(
      ({ family, style }) => family === font.family && (!font.style || style === font.style),
    );
    const names = found.map(({ family, style }) => `${family}/${style}`);
    if (!names.length || names.some((name) => this.broken.includes(name))) {
      throw new Error(`in loadFontAsync: could not load ${font.family}`);
    }
    for (const name of names) this.loaded.add(name);
  };
  /** Fonts are only loaded while the plugin is open. */
  reopen = () => this.loaded.clear();
  isLoaded = ({ family, style }: FontName) => this.loaded.has(`${family}/${style}`);

  createTextStyle = (): TextStyle => {
    const { variables, loaded } = this;
    const bound: Partial<Record<Bindable, string>> = {};
    let name = "Style";
    const raw = {
      fontName: { family: "Inter", style: "Regular" } as FontName,
      fontSize: 12,
      lineHeight: { unit: "AUTO" } as LineHeight,
      letterSpacing: { unit: "PERCENT", value: 0 } as LetterSpacing,
      textCase: "ORIGINAL" as TextCase,
      description: "",
    };
    const follow = (field: Bindable): VariableValue | undefined => {
      let value: VariableValue | undefined;
      for (let id = bound[field]; id; ) {
        const variable = variables.variables.find((v) => v.id === id);
        value = variable && Object.values(variable.valuesByMode)[0];
        id = typeof value === "object" && "id" in value ? value.id : undefined;
      }
      return value;
    };
    const fontName = (): FontName => ({
      family: (follow("fontFamily") as string | undefined) ?? raw.fontName.family,
      style: (follow("fontStyle") as string | undefined) ?? raw.fontName.style,
    });
    const needFont = ({ family, style }: FontName) => {
      if (!loaded.has(`${family}/${style}`)) throw new Error(`in set: unloaded font ${family} ${style}`);
    };
    const write = (...fields: Bindable[]) => {
      if (this.refuse.includes(name)) throw new Error("in set: refused");
      const taken = fields.find((field) => bound[field]);
      if (taken) throw new Error(`in set: ${taken} is bound to a variable`);
      this.writes++;
    };

    this.writes++;
    const style = {
      id: `S:${this.styles.length + 1}`,
      type: "TEXT",
      remote: false,
      get name() {
        return name;
      },
      set name(next: string) {
        name = next;
      },
      get fontName() {
        return fontName();
      },
      set fontName(next: FontName) {
        needFont(next);
        write("fontFamily", "fontStyle");
        raw.fontName = next;
      },
      get fontSize() {
        return (follow("fontSize") as number | undefined) ?? raw.fontSize;
      },
      set fontSize(next: number) {
        needFont(fontName());
        write("fontSize");
        raw.fontSize = next;
      },
      get lineHeight() {
        const value = follow("lineHeight") as number | undefined;
        return value === undefined ? raw.lineHeight : { unit: "PIXELS", value };
      },
      set lineHeight(next: LineHeight) {
        needFont(fontName());
        write("lineHeight");
        raw.lineHeight = next;
      },
      get letterSpacing() {
        return raw.letterSpacing;
      },
      set letterSpacing(next: LetterSpacing) {
        needFont(fontName());
        write();
        raw.letterSpacing = next;
      },
      get textCase() {
        return raw.textCase;
      },
      set textCase(next: TextCase) {
        needFont(fontName());
        write();
        raw.textCase = next;
      },
      get description() {
        return raw.description;
      },
      set description(next: string) {
        write();
        raw.description = next;
      },
      get boundVariables() {
        return Object.fromEntries(
          Object.entries(bound).map(([field, id]) => [field, { type: "VARIABLE_ALIAS", id }]),
        );
      },
      setBoundVariable: (field: Bindable, variable: Variable | null) => {
        if (variable && variable.resolvedType !== FIELD_TYPES[field]) {
          throw new Error(`in setBoundVariable: ${field} needs ${FIELD_TYPES[field]}`);
        }
        needFont(fontName());
        const before = { font: fontName(), size: style.fontSize, line: style.lineHeight };
        write();
        if (variable) {
          bound[field] = variable.id;
          needFont(fontName());
          return;
        }
        delete bound[field];
        // Unbinding keeps the look.
        raw.fontName = before.font;
        raw.fontSize = before.size;
        raw.lineHeight = before.line;
      },
    } as unknown as TextStyle;
    this.styles.push(style);
    return style;
  };

  /** Listed in panel order. Only styles in one folder can be ordered. */
  moveLocalTextStyleAfter = (target: TextStyle, reference: TextStyle | null): void => {
    const folder = ({ name }: TextStyle) => name.slice(0, name.lastIndexOf("/") + 1);
    if (reference && folder(target) !== folder(reference)) {
      throw new Error("in moveLocalTextStyleAfter: not in the same folder");
    }
    if (this.refuse.includes(target.name)) throw new Error("in move: refused");
    this.writes++;
    this.styles.splice(this.styles.indexOf(target), 1);
    this.styles.splice(reference ? this.styles.indexOf(reference) + 1 : 0, 0, target);
  };

  find(name: string): TextStyle {
    const style = this.styles.find((candidate) => candidate.name === name);
    if (!style) throw new Error(`no text style ${name}`);
    return style;
  }
}
