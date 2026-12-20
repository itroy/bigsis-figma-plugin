import {
  variableKey,
  type DesiredCollection,
  type DesiredValue,
  type DesiredVariable,
} from "./desired";
import {
  matchModes,
  planSync,
  readFileState,
  sameDescription,
  sameScopes,
  sameValue,
  type VariableRef,
  type VariablesPort,
} from "./plan";

export type SyncResult = {
  /** Modes Figma refused to add, usually because of the file's plan. */
  skippedModes: { collection: string; mode: string }[];
  failures: (VariableRef & { message: string })[];
  /** Every variable we produce that is now in the file, by variable key. */
  variables: ReadonlyMap<string, Variable>;
};

export const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Writes only what differs. Creates and updates; never deletes. */
export async function applySync(
  api: VariablesPort,
  desired: DesiredCollection[],
): Promise<SyncResult> {
  const { conflicts } = await planSync(api, desired);
  const blocked = new Set(conflicts.map(({ collection, name }) => variableKey(collection, name)));
  const file = await readFileState(api);

  const skippedModes: SyncResult["skippedModes"] = [];
  const failures: SyncResult["failures"] = [];
  const variables = new Map<string, Variable>();
  const pending: { wanted: DesiredVariable; variable: Variable; modeIds: Map<string, string> }[] = [];

  // Every variable has to exist before aliases can point at it.
  for (const { name, modes, variables: wantedVariables } of desired) {
    const existing = file.collections.get(name);
    let collection: VariableCollection;
    try {
      collection = existing ?? api.createVariableCollection(name);
    } catch (error) {
      failures.push({ collection: name, name, message: messageOf(error) });
      continue;
    }
    const { modeIds, renameFirst } = matchModes(collection, modes, !existing);
    try {
      if (renameFirst) collection.renameMode(modeIds.get(modes[0]!)!, modes[0]!);
    } catch (error) {
      failures.push({ collection: name, name: `${name}/${modes[0]}`, message: messageOf(error) });
    }
    for (const mode of modes) {
      if (modeIds.has(mode)) continue;
      try {
        modeIds.set(mode, collection.addMode(mode));
      } catch (error) {
        // Figma's wording for a file whose plan allows no more modes.
        if (/limited to/i.test(messageOf(error))) skippedModes.push({ collection: name, mode });
        else failures.push({ collection: name, name: `${name}/${mode}`, message: messageOf(error) });
      }
    }
    // With nowhere to put a value, the variables would be blank.
    if (modeIds.size === 0) continue;
    for (const wanted of wantedVariables) {
      const key = variableKey(name, wanted.name);
      if (blocked.has(key)) continue;
      try {
        const variable =
          file.variables.get(key) ?? api.createVariable(wanted.name, collection, wanted.type);
        variables.set(key, variable);
        pending.push({ wanted, variable, modeIds });
      } catch (error) {
        failures.push({ collection: name, name: wanted.name, message: messageOf(error) });
      }
    }
  }

  const toFigma = (value: DesiredValue): VariableValue => {
    if (typeof value !== "object" || !("alias" in value)) return value;
    const target = variables.get(value.alias);
    if (!target) throw new Error(`alias target ${value.alias} could not be created`);
    return api.createVariableAlias(target);
  };

  for (const { wanted, variable, modeIds } of pending) {
    try {
      if (variable.name !== wanted.name) variable.name = wanted.name;
      if (!sameScopes(variable.scopes, wanted.scopes)) variable.scopes = [...wanted.scopes];
      if (!sameDescription(variable, wanted)) variable.description = wanted.description!;
      for (const [mode, value] of Object.entries(wanted.values)) {
        const modeId = modeIds.get(mode);
        if (!modeId || sameValue(variable.valuesByMode[modeId], value, variables)) continue;
        variable.setValueForMode(modeId, toFigma(value));
      }
    } catch (error) {
      failures.push({ collection: wanted.collection, name: wanted.name, message: messageOf(error) });
    }
  }
  return { skippedModes, failures, variables };
}
