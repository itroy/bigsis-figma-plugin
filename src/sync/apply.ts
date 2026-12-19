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

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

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
    const collection = file.collections.get(name) ?? api.createVariableCollection(name);
    const { modeIds, renameFirst } = matchModes(collection, modes);
    if (renameFirst) collection.renameMode(modeIds.get(modes[0]!)!, modes[0]!);
    for (const mode of modes) {
      if (modeIds.has(mode)) continue;
      try {
        modeIds.set(mode, collection.addMode(mode));
      } catch {
        skippedModes.push({ collection: name, mode });
      }
    }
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
