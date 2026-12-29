import type { TokenSet } from "../generator";
import { applySync, type SyncResult } from "./apply";
import { desiredCollections, desiredTextStyles, variableKey } from "./desired";
import { hasChanges, planSync, readFileState, type SyncPlan, type VariablesPort } from "./plan";
import { applyTextStyles, planTextStyles, type TextPort, type TextStylePlan } from "./text-styles";

export type FilePort = { variables: VariablesPort; text: TextPort };
/** Everything applying would do to the file. */
export type FilePlan = SyncPlan & { textStyles: TextStylePlan };

export const needsApply = (plan: FilePlan): boolean =>
  hasChanges(plan) ||
  [plan.textStyles.created, plan.textStyles.changed, plan.textStyles.reordered].some(
    (list) => list.length > 0,
  );

export async function planFile(
  api: FilePort,
  tokens: TokenSet,
  fonts: readonly FontName[],
): Promise<FilePlan> {
  const plan = await planSync(api.variables, desiredCollections(tokens));
  const { variables } = await readFileState(api.variables);
  const blocked = new Set(plan.conflicts.map(({ collection, name }) => variableKey(collection, name)));
  const textStyles = await planTextStyles(
    api.text,
    desiredTextStyles(tokens),
    fonts,
    variables,
    (key) => !blocked.has(key),
  );
  return { ...plan, textStyles };
}

export const applyFile = (
  api: FilePort,
  tokens: TokenSet,
  fonts: readonly FontName[],
): Promise<SyncResult> =>
  applyTextStyles(api.text, desiredTextStyles(tokens), fonts, () =>
    applySync(api.variables, desiredCollections(tokens)),
  );
