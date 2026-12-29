import type { VariablesPort } from "../../src/sync/plan";

type Options = {
  /** Figma's plans cap the modes in a collection; Starter allows one. */
  modeLimit?: number;
  /** Collections that can't be created. */
  refuseCollections?: string[];
  /** Tells two files' IDs apart. */
  idPrefix?: string;
  /** Names that throw when written, to stand in for an unexpected refusal. */
  refuse?: string[];
};

const isAlias = (value: VariableValue): value is VariableAlias =>
  typeof value === "object" && "type" in value && value.type === "VARIABLE_ALIAS";

/** Numbers and colour channels come back with 32-bit precision. */
function asStored(value: VariableValue): VariableValue {
  if (typeof value === "number") return Math.fround(value);
  if (typeof value !== "object" || isAlias(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([channel, amount]) => [channel, Math.fround(amount)]),
  ) as unknown as RGBA;
}

/**
 * Stands in for figma.variables, with the rules that could trip up a sync:
 * unique names, values and aliases that match the type, and a mode limit.
 */
export class FakeVariables implements VariablesPort {
  writes = 0;
  readonly collections: VariableCollection[] = [];
  readonly variables: Variable[] = [];
  private nextId = 1;
  private options: Options;

  constructor(options: Options = {}) {
    this.options = options;
  }

  private id(kind: string): string {
    return `${this.options.idPrefix ?? ""}${kind}:${this.nextId++}`;
  }

  getLocalVariableCollectionsAsync = async () => [...this.collections];
  getLocalVariablesAsync = async () => [...this.variables];

  createVariableCollection = (name: string): VariableCollection => {
    if (this.options.refuseCollections?.includes(name)) throw new Error("in create: refused");
    this.writes++;
    const modes = [{ modeId: this.id("mode"), name: "Mode 1" }];
    const collection = {
      id: this.id("collection"),
      name,
      remote: false,
      isExtension: false,
      modes,
      defaultModeId: modes[0]!.modeId,
      renameMode: (modeId: string, newName: string) => {
        this.writes++;
        const mode = modes.find((m) => m.modeId === modeId);
        if (!mode) throw new Error(`in renameMode: no mode ${modeId}`);
        mode.name = newName;
      },
      addMode: (modeName: string) => {
        const limit = this.options.modeLimit ?? Infinity;
        if (modes.length >= limit) throw new Error(`in addMode: Limited to ${limit} modes only`);
        this.writes++;
        const modeId = this.id("mode");
        modes.push({ modeId, name: modeName });
        return modeId;
      },
    } as unknown as VariableCollection;
    this.collections.push(collection);
    return collection;
  };

  createVariable = (
    name: string,
    collection: VariableCollection | string,
    resolvedType: VariableResolvedDataType,
  ): Variable => {
    if (typeof collection === "string") throw new Error("in createVariable: pass the collection");
    if (/[.{}]/.test(name)) throw new Error(`in createVariable: invalid variable name ${name}`);
    if (this.variables.some((v) => v.name === name && v.variableCollectionId === collection.id)) {
      throw new Error(`in createVariable: duplicate variable name ${name}`);
    }
    this.writes++;

    const valuesByMode: Record<string, VariableValue> = {};
    let scopes: VariableScope[] = ["ALL_SCOPES"];
    let description = "";
    let current = name;
    const siblings = () => this.variables.filter((v) => v.variableCollectionId === collection.id);
    const write = () => {
      if (this.options.refuse?.includes(name)) throw new Error("in set: refused");
      this.writes++;
    };
    const variable = {
      id: this.id("variable"),
      get name() {
        return current;
      },
      set name(next: string) {
        const taken = siblings().some((v) => v.name === next);
        if (taken) throw new Error(`in set_name: duplicate variable name ${next}`);
        write();
        current = next;
      },
      remote: false,
      variableCollectionId: collection.id,
      resolvedType,
      get valuesByMode() {
        return { ...valuesByMode };
      },
      get scopes() {
        return [...scopes];
      },
      set scopes(next: VariableScope[]) {
        write();
        scopes = next;
      },
      get description() {
        return description;
      },
      set description(next: string) {
        write();
        description = next;
      },
      resolveForConsumer: () => {
        let value = Object.values(valuesByMode)[0];
        while (value !== undefined && isAlias(value)) {
          const { id } = value;
          value = Object.values(this.variables.find((v) => v.id === id)!.valuesByMode)[0];
        }
        return { value, resolvedType };
      },
      setValueForMode: (modeId: string, value: VariableValue) => {
        if (!collection.modes.some((mode) => mode.modeId === modeId)) {
          throw new Error(`in setValueForMode: no mode ${modeId}`);
        }
        this.checkType(resolvedType, value);
        write();
        valuesByMode[modeId] = asStored(value);
      },
    } as unknown as Variable;
    this.variables.push(variable);
    return variable;
  };

  createVariableAlias = (variable: Variable): VariableAlias => ({
    type: "VARIABLE_ALIAS",
    id: variable.id,
  });

  private checkType(type: VariableResolvedDataType, value: VariableValue): void {
    if (isAlias(value)) {
      const target = this.variables.find((variable) => variable.id === value.id);
      if (!target) throw new Error("in setValueForMode: alias target does not exist");
      if (target.resolvedType !== type) throw new Error("in setValueForMode: alias type mismatch");
      return;
    }
    const expected: Record<string, string> = { COLOR: "object", FLOAT: "number", STRING: "string" };
    if (typeof value !== expected[type]) throw new Error(`in setValueForMode: expected ${type}`);
  }

  find(collection: string, name: string): Variable {
    const id = this.collections.find((c) => c.name === collection)?.id;
    const variable = this.variables.find((v) => v.variableCollectionId === id && v.name === name);
    if (!variable) throw new Error(`no variable ${collection}/${name}`);
    return variable;
  }

  value(collection: string, name: string, mode: string): VariableValue | undefined {
    const modes = this.collections.find((c) => c.name === collection)?.modes;
    const modeId = modes?.find((m) => m.name === mode)?.modeId;
    return modeId ? this.find(collection, name).valuesByMode[modeId] : undefined;
  }
}
