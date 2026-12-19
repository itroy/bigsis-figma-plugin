import { messageOf } from "../sync/apply";
import { variableKey } from "../sync/desired";
import { readFileState, type VariablesPort } from "../sync/plan";
import type { TextPort } from "../sync/text-styles";
import { findLinks, type BindPort, type Link } from "./links";
import { namesHere } from "./names";

/** The parts of Figma relinking uses. */
export type RelinkPort = {
  variables: VariablesPort &
    BindPort["variables"] &
    Pick<VariablesAPI, "getVariableByIdAsync" | "getVariableCollectionByIdAsync">;
  text: TextPort;
  styles: { getStyleByIdAsync: (id: string) => Promise<BaseStyle | null> };
  page: () => PageNode;
};

/** What relinking would do. Plain data, so it can be posted to the panel. */
export type RelinkPlan = {
  /** This file has variables to link to. */
  ready: boolean;
  /** Selected layers. None means the whole page. */
  selected: number;
  variables: number;
  textStyles: number;
  modes: number;
  /** Left alone: nothing here goes by that name. */
  unmatched: { kind: "variable" | "style" | "mode"; name: string; count: number }[];
  /** Component copies left alone, by layer name. */
  copies: string[];
};

export type RelinkResult = { moved: number; failures: { layer: string; message: string }[] };

export type Scan = {
  plan: RelinkPlan;
  /** Differs whenever a link, a layer or a match does. */
  fingerprint: string;
  move: () => Promise<RelinkResult>;
};

type Layer = SceneNode | PageNode;
/** What a link leads to: ours already, a move to make, or a name nothing here has. */
type Match =
  | "ours"
  | { count: "variables" | "textStyles" | "modes"; to: string; move: () => void | Promise<void> }
  | { unmatched: RelinkPlan["unmatched"][number]["kind"]; name: string };

/** Looks a thing up once, however many links lead to it. */
function remember<T>(look: (id: string) => Promise<T>): (id: string) => Promise<T> {
  const known = new Map<string, Promise<T>>();
  return (id) => {
    const found = known.get(id) ?? look(id);
    known.set(id, found);
    return found;
  };
}

async function makeMatcher(port: RelinkPort) {
  const file = await readFileState(port.variables);
  const localCollections = new Set(
    (await port.variables.getLocalVariableCollectionsAsync()).map(({ id }) => id),
  );
  const localVariables = new Set((await port.variables.getLocalVariablesAsync()).map(({ id }) => id));
  const localStyles = new Map<string, TextStyle>();
  for (const style of await port.text.getLocalTextStylesAsync()) {
    if (!localStyles.has(style.name)) localStyles.set(style.name, style);
  }

  // Something from a file that is gone may come back as nothing, or as an error.
  const collection = remember((id) =>
    port.variables.getVariableCollectionByIdAsync(id).catch(() => null),
  );
  const style = remember((id) => port.styles.getStyleByIdAsync(id).catch(() => null));
  const variable = remember(async (id): Promise<Variable | { missing: string }> => {
    const found = await port.variables.getVariableByIdAsync(id).catch(() => null);
    const from = found && (await collection(found.variableCollectionId));
    if (!found || !from) return { missing: found?.name ?? id };
    const here = namesHere(found.name)
      .map((name) => file.variables.get(variableKey(from.name, name)))
      .find((candidate) => candidate?.resolvedType === found.resolvedType);
    return here ?? { missing: variableKey(from.name, found.name) };
  });

  async function match(layer: Layer, link: Link): Promise<Match> {
    if (link.kind === "variable") {
      if (localVariables.has(link.id)) return "ours";
      const to = await variable(link.id);
      if ("missing" in to) return { unmatched: "variable", name: to.missing };
      return { count: "variables", to: to.id, move: () => link.move(to) };
    }
    if (link.kind === "mode") {
      if (localCollections.has(link.id)) return "ours";
      const from = await collection(link.id);
      const to = from && file.collections.get(from.name);
      const name = from?.modes.find(({ modeId }) => modeId === link.modeId)?.name;
      // With one mode there is nothing to choose. One chosen here already wins.
      if (!from || !to || from.modes.length < 2 || layer.explicitVariableModes[to.id]) return "ours";
      const mode = to.modes.find((candidate) => candidate.name === name);
      if (!mode) return { unmatched: "mode", name: `${from.name}: ${name ?? link.modeId}` };
      const move = () => layer.setExplicitVariableModeForCollection(to, mode.modeId);
      return { count: "modes", to: mode.modeId, move };
    }
    const from = await style(link.id);
    if (from && !from.remote) return "ours";
    const to = link.kind === "textStyle" && from && localStyles.get(from.name);
    if (!to) return { unmatched: "style", name: from?.name ?? link.id };
    return { count: "textStyles", to: to.id, move: () => link.move(to) };
  }
  return { match, ready: file.variables.size > 0 };
}

/** Reads every link in the selection, or on the page, and changes nothing. */
export async function scan(port: RelinkPort): Promise<Scan> {
  const page = port.page();
  const { selection } = page;
  const { match, ready } = await makeMatcher(port);

  const layers: Layer[] = selection.length ? [] : [page];
  const instances: InstanceNode[] = [];
  const walk = (node: SceneNode) => {
    if (node.type === "INSTANCE") return void instances.push(node);
    layers.push(node);
    if ("children" in node) node.children.forEach(walk);
  };
  (selection.length ? selection : page.children).forEach(walk);

  const plan: RelinkPlan = {
    ready,
    selected: selection.length,
    variables: 0,
    textStyles: 0,
    modes: 0,
    unmatched: [],
    copies: [],
  };
  const moves: { layer: Layer; move: () => void | Promise<void> }[] = [];
  const trail: string[] = [];
  const withMoves = new Set<string>();
  for (const layer of layers) {
    for (const link of findLinks(port, layer)) {
      const found = await match(layer, link);
      if (found === "ours") continue;
      if ("unmatched" in found) {
        const { unmatched: kind, name } = found;
        const known = plan.unmatched.find((other) => other.kind === kind && other.name === name);
        if (known) known.count++;
        else plan.unmatched.push({ kind, name, count: 1 });
        trail.push(`${layer.id} ${link.id}`);
        continue;
      }
      plan[found.count]++;
      moves.push({ layer, move: found.move });
      withMoves.add(layer.id);
      trail.push(`${layer.id} ${link.id} ${found.to}`);
    }
  }

  const hasMoves = (node: SceneNode): boolean =>
    withMoves.has(node.id) || ("children" in node && node.children.some(hasMoves));
  const isForeign = async (node: SceneNode): Promise<boolean> => {
    for (const link of findLinks(port, node)) {
      // What has no match here would look the same after relinking its main component.
      const found = await match(node, link);
      if (found !== "ours" && !("unmatched" in found)) return true;
    }
    if (!("children" in node)) return false;
    for (const child of node.children) if (await isForeign(child)) return true;
    return false;
  };
  for (const instance of instances) {
    const main = await instance.getMainComponentAsync();
    const follows = !!main && hasMoves(main);
    if (!follows && (await isForeign(instance))) {
      plan.copies.push(instance.name);
      trail.push(instance.id);
    }
  }

  return { plan, fingerprint: trail.join("\n"), move: () => moveAll(port, moves) };
}

async function moveAll(
  port: RelinkPort,
  moves: { layer: Layer; move: () => void | Promise<void> }[],
): Promise<RelinkResult> {
  // Text can't change before the fonts it uses now are loaded.
  const families = new Set<string>();
  for (const { layer } of moves) {
    if (layer.type !== "TEXT") continue;
    for (const { fontName } of layer.getStyledTextSegments(["fontName"])) families.add(fontName.family);
  }
  await Promise.allSettled([...families].map((family) => port.text.loadFontAsync({ family })));

  const result: RelinkResult = { moved: 0, failures: [] };
  for (const { layer, move } of moves) {
    try {
      await move();
      result.moved++;
    } catch (error) {
      const failure = { layer: layer.name, message: messageOf(error) };
      const same = result.failures.some(
        (other) => other.layer === failure.layer && other.message === failure.message,
      );
      if (!same) result.failures.push(failure);
    }
  }
  return result;
}
