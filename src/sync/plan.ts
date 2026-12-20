import {
  variableKey,
  type DesiredCollection,
  type DesiredValue,
  type DesiredVariable,
  type Rgba,
} from "./desired";

/** The parts of figma.variables the sync uses. */
export type VariablesPort = Pick<
  VariablesAPI,
  | "getLocalVariableCollectionsAsync"
  | "getLocalVariablesAsync"
  | "createVariableCollection"
  | "createVariable"
  | "createVariableAlias"
>;

export type VariableRef = { collection: string; name: string };
/** `before` and `after` are for display: a hex, a number, text or an alias's name. */
export type ValueChange = { mode: string; before: string; after: string };
export type VariableChange = VariableRef & {
  /** Its name in the file, when that is one we have since changed. */
  renamedFrom?: string;
  values: ValueChange[];
  details: ("scopes" | "description")[];
};

/** What applying would do. Plain data, so it can be posted to the panel. */
export type SyncPlan = {
  newCollections: string[];
  /** Modes missing from collections that already exist. */
  newModes: { collection: string; mode: string }[];
  created: VariableRef[];
  changed: VariableChange[];
  /** In one of our collections, but not ours. Never deleted. */
  unused: VariableRef[];
  /** Left alone: the name has another type, or an alias leads to one that does. */
  conflicts: (VariableRef & { reason: "type" | "alias" })[];
  unchanged: number;
};

export const hasChanges = (plan: SyncPlan): boolean =>
  [plan.newCollections, plan.newModes, plan.created, plan.changed].some((list) => list.length > 0);

/** Variables we have renamed, by key. They are renamed in the file too, so links to them hold. */
const RENAMED = [
  { from: variableKey("Grid", "grid/columns"), to: variableKey("Grid", "grid/count") },
];

/**
 * What the file holds now, by collection name and variable key. A variable
 * still under an earlier name is listed under today's.
 */
export type FileState = {
  collections: Map<string, VariableCollection>;
  variables: Map<string, Variable>;
};

export async function readFileState(api: VariablesPort): Promise<FileState> {
  const collections = new Map<string, VariableCollection>();
  const nameById = new Map<string, string>();
  for (const collection of await api.getLocalVariableCollectionsAsync()) {
    // Figma allows two collections with one name; the first is ours.
    if (collection.isExtension || collections.has(collection.name)) continue;
    collections.set(collection.name, collection);
    nameById.set(collection.id, collection.name);
  }
  const variables = new Map<string, Variable>();
  for (const variable of await api.getLocalVariablesAsync()) {
    const collection = nameById.get(variable.variableCollectionId);
    if (collection) variables.set(variableKey(collection, variable.name), variable);
  }
  for (const { from, to } of RENAMED) {
    const earlier = variables.get(from);
    // With both in the file, the earlier one is left to be flagged as unused.
    if (!earlier || variables.has(to)) continue;
    variables.delete(from);
    variables.set(to, earlier);
  }
  return { collections, variables };
}

/**
 * Finds each mode we need. Missing ones are left out. `renameFirst` is for a
 * collection whose modes nobody has named yet.
 */
export function matchModes(
  collection: VariableCollection,
  wanted: readonly string[],
  isNew = false,
): { modeIds: Map<string, string>; renameFirst: boolean } {
  const modeIds = new Map<string, string>();
  for (const { name, modeId } of collection.modes) {
    if (wanted.includes(name)) modeIds.set(name, modeId);
  }
  if (modeIds.size > 0) return { modeIds, renameFirst: false };
  const first = wanted[0]!;
  // "Mode 1" is what Figma calls the mode of a collection nobody has set up.
  const isUnnamed = isNew || (collection.modes.length === 1 && collection.modes[0]!.name === "Mode 1");
  // With one mode there is no doubt which it is, so its name doesn't matter.
  if (wanted.length === 1 || isUnnamed) modeIds.set(first, collection.defaultModeId);
  return { modeIds, renameFirst: isNew || (isUnnamed && wanted.length > 1) };
}

const isAlias = (value: VariableValue): value is VariableAlias =>
  typeof value === "object" && "type" in value && value.type === "VARIABLE_ALIAS";
const isColour = (value: unknown): value is RGB | RGBA =>
  typeof value === "object" && value !== null && "r" in value;

const toHex = (colour: RGB | RGBA | Rgba): string => {
  const alpha = "a" in colour ? colour.a : 1;
  const channels = [colour.r, colour.g, colour.b, ...(alpha < 1 ? [alpha] : [])];
  return `#${channels
    .map((c) => Math.round(c * 255).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
};

/** Figma may hand back a number or colour with a tiny rounding error. */
export function sameValue(
  current: VariableValue | undefined,
  wanted: DesiredValue,
  variables: ReadonlyMap<string, Variable>,
): boolean {
  if (current === undefined) return false;
  if (typeof wanted === "object" && "alias" in wanted) {
    return isAlias(current) && current.id === variables.get(wanted.alias)?.id;
  }
  if (typeof wanted === "object") return isColour(current) && toHex(current) === toHex(wanted);
  if (typeof wanted === "number") {
    return typeof current === "number" && Math.abs(current - wanted) < 0.0001;
  }
  return current === wanted;
}

export const sameScopes = (a: readonly VariableScope[], b: readonly VariableScope[]): boolean =>
  a.length === b.length && a.every((scope) => b.includes(scope));

/** A description is only ours to write when the token has one. */
export const sameDescription = (variable: Variable, wanted: DesiredVariable): boolean =>
  wanted.description === undefined || variable.description === wanted.description;

function findConflicts(desired: DesiredVariable[], file: FileState): SyncPlan["conflicts"] {
  const reasons = new Map<string, "type" | "alias">();
  for (const { collection, name, type } of desired) {
    const key = variableKey(collection, name);
    const existing = file.variables.get(key);
    if (existing && existing.resolvedType !== type) reasons.set(key, "type");
  }
  // An alias can lead to a conflict through other aliases, so repeat until settled.
  for (let before = -1; before !== reasons.size; ) {
    before = reasons.size;
    for (const { collection, name, values } of desired) {
      const key = variableKey(collection, name);
      const blocked = Object.values(values).some(
        (value) => typeof value === "object" && "alias" in value && reasons.has(value.alias),
      );
      if (blocked && !reasons.has(key)) reasons.set(key, "alias");
    }
  }
  return desired.flatMap(({ collection, name }) => {
    const reason = reasons.get(variableKey(collection, name));
    return reason ? [{ collection, name, reason }] : [];
  });
}

export async function planSync(api: VariablesPort, desired: DesiredCollection[]): Promise<SyncPlan> {
  const file = await readFileState(api);
  const all = desired.flatMap((collection) => collection.variables);
  const conflicts = findConflicts(all, file);
  const blocked = new Set(conflicts.map(({ collection, name }) => variableKey(collection, name)));

  const nameById = new Map([...file.variables.values()].map((v) => [v.id, v.name]));
  const showCurrent = (value: VariableValue | undefined): string => {
    if (value === undefined) return "";
    if (isAlias(value)) return nameById.get(value.id) ?? value.id;
    if (isColour(value)) return toHex(value);
    return typeof value === "number" ? String(Number(value.toFixed(4))) : String(value);
  };
  const nameByKey = new Map(all.map((v) => [variableKey(v.collection, v.name), v.name]));
  const showWanted = (value: DesiredValue): string => {
    if (typeof value !== "object") return String(value);
    return "alias" in value ? (nameByKey.get(value.alias) ?? value.alias) : toHex(value);
  };

  const plan: SyncPlan = {
    newCollections: [],
    newModes: [],
    created: [],
    changed: [],
    unused: [],
    conflicts,
    unchanged: 0,
  };

  for (const { name: collection, modes, variables } of desired) {
    const existing = file.collections.get(collection);
    const { modeIds, renameFirst } = existing
      ? matchModes(existing, modes)
      : { modeIds: new Map<string, string>(), renameFirst: false };
    if (!existing) plan.newCollections.push(collection);
    else {
      const missing = modes.filter((mode, i) => !modeIds.has(mode) || (renameFirst && i === 0));
      plan.newModes.push(...missing.map((mode) => ({ collection, mode })));
    }

    for (const wanted of variables) {
      const { name } = wanted;
      const key = variableKey(collection, name);
      if (blocked.has(key)) continue;
      const variable = file.variables.get(key);
      if (!variable) {
        plan.created.push({ collection, name });
        continue;
      }
      const values = Object.entries(wanted.values).flatMap(([mode, value]): ValueChange[] => {
        const modeId = modeIds.get(mode);
        if (!modeId) return []; // Covered by newModes.
        const current = variable.valuesByMode[modeId];
        if (sameValue(current, value, file.variables)) return [];
        return [{ mode, before: showCurrent(current), after: showWanted(value) }];
      });
      const details: VariableChange["details"] = [];
      if (!sameScopes(variable.scopes, wanted.scopes)) details.push("scopes");
      if (!sameDescription(variable, wanted)) details.push("description");
      const renamed = variable.name !== name && { renamedFrom: variable.name };
      if (renamed || values.length || details.length) {
        plan.changed.push({ collection, name, ...renamed, values, details });
      } else plan.unchanged++;
    }
  }

  const produced = new Set(all.map((v) => variableKey(v.collection, v.name)));
  const ours = new Set(desired.map((collection) => collection.name));
  for (const [collection, { id }] of file.collections) {
    if (!ours.has(collection)) continue;
    for (const [key, variable] of file.variables) {
      if (variable.variableCollectionId !== id) continue;
      if (!produced.has(key)) {
        plan.unused.push({ collection, name: variable.name });
      }
    }
  }
  return plan;
}
