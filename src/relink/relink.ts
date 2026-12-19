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
  /** Left alone: variables in places the plugin can't change. */
  stuck: RelinkPlan["unmatched"];
  /** Component copies left alone, by layer name. */
  copies: string[];
  /** Copies outside the selection that will follow the main components in it. */
  elsewhere: number;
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
  | { unmatched: RelinkPlan["unmatched"][number]["kind"]; name: string }
  | { stuck: "variable"; name: string };

/** A colour every version of Big Sis here has, so its presence means settings were applied. */
const SIGN = "Primitives/color/brand/primary/500";
/** Layers between pauses, so Figma stays responsive on a big page. */
const BATCH = 250;
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Looks a thing up once, however many links lead to it. */
function remember<T>(look: (id: string) => Promise<T>): (id: string) => Promise<T> {
  const known = new Map<string, Promise<T>>();
  return (id) => {
    const found = known.get(id) ?? look(id);
    known.set(id, found);
    return found;
  };
}

type Parent = (BaseNode & ChildrenMixin) | null;
/** The layers around this one, nearest first, up to and including the page. */
function ancestors(node: Layer): Layer[] {
  const found: Layer[] = [];
  for (let at = node.parent as Parent; at && at.type !== "DOCUMENT"; at = at.parent as Parent) {
    found.push(at as Layer);
  }
  return found;
}

/** The modes a layer takes from the layers around it; the nearest one counts. */
function inheritedModes(node: SceneNode): Link[] {
  const modes = new Map<string, string>();
  for (const around of ancestors(node)) {
    for (const [id, modeId] of Object.entries(around.explicitVariableModes ?? {})) {
      if (!modes.has(id)) modes.set(id, modeId);
    }
  }
  for (const id of Object.keys(node.explicitVariableModes ?? {})) modes.delete(id);
  return [...modes].map(([id, modeId]) => ({ kind: "mode", id, modeId }));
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

  const fullName = async (found: Variable) =>
    variableKey((await collection(found.variableCollectionId))?.name ?? "", found.name);

  /** `inherited` means the mode comes from a layer around this one. */
  async function match(layer: Layer, link: Link, inherited = false): Promise<Match> {
    if (link.kind === "stuck") {
      if (localVariables.has(link.id)) return "ours";
      const found = await variable(link.id);
      return { stuck: "variable", name: "missing" in found ? found.missing : await fullName(found) };
    }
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
      if (!from) return { unmatched: "mode", name: link.id };
      const name = from.modes.find(({ modeId }) => modeId === link.modeId)?.name;
      // With one mode there is nothing to choose. One chosen here already wins.
      if (from.modes.length < 2 || (to && layer.explicitVariableModes[to.id])) return "ours";
      if (to && inherited && ancestors(layer).some((node) => node.explicitVariableModes?.[to.id])) return "ours";
      const mode = to?.modes.find((candidate) => candidate.name === name);
      if (!to || !mode) return { unmatched: "mode", name: `${from.name}: ${name ?? link.modeId}` };
      const move = () => layer.setExplicitVariableModeForCollection(to, mode.modeId);
      return { count: "modes", to: mode.modeId, move };
    }
    const from = await style(link.id);
    if (from && !from.remote) return "ours";
    const to = link.kind === "textStyle" && from && localStyles.get(from.name);
    if (!to) return { unmatched: "style", name: from?.name ?? link.id };
    return { count: "textStyles", to: to.id, move: () => link.move(to) };
  }
  return { match, ready: file.variables.has(SIGN) };
}

const childrenOf = (node: SceneNode): readonly SceneNode[] => ("children" in node ? node.children : []);

/**
 * Reads every link in the selection, or on the page, and changes nothing.
 * Returns nothing if `stopped` says nobody is waiting for the answer any more.
 */
export async function scan(
  port: RelinkPort,
  stopped: () => boolean = () => false,
): Promise<Scan | undefined> {
  const page = port.page();
  const { selection } = page;
  const { match, ready } = await makeMatcher(port);
  let read = 0;
  /** True when it is time to give up. */
  const breathe = async (): Promise<boolean> => {
    if (++read % BATCH) return false;
    await pause();
    return stopped();
  };

  const plan: RelinkPlan = {
    ready,
    selected: selection.length,
    variables: 0,
    textStyles: 0,
    modes: 0,
    unmatched: [],
    stuck: [],
    copies: [],
    elsewhere: 0,
  };
  const moves: Move[] = [];
  const trail: string[] = [];
  const withMoves = new Set<string>();
  const note = (list: RelinkPlan["unmatched"], kind: (typeof list)[number]["kind"], name: string) => {
    const known = list.find((other) => other.kind === kind && other.name === name);
    if (known) known.count++;
    else list.push({ kind, name, count: 1 });
  };
  const take = async (layer: Layer, link: Link, inherited = false) => {
    const found = await match(layer, link, inherited);
    if (found === "ours") return;
    trail.push(`${layer.id} ${link.id}`);
    if ("unmatched" in found) note(plan.unmatched, found.unmatched, found.name);
    else if ("stuck" in found) note(plan.stuck, found.stuck, found.name);
    else {
      plan[found.count]++;
      moves.push({ layer, name: layer.name, isText: "getStyledTextSegments" in layer, move: found.move });
      if (found.count !== "modes") withMoves.add(layer.id);
      trail.push(found.to);
    }
  };

  const layers: Layer[] = selection.length ? [] : [page];
  const instances: InstanceNode[] = [];
  const walk = (node: SceneNode) => {
    if (node.type === "INSTANCE") return void instances.push(node);
    layers.push(node);
    childrenOf(node).forEach(walk);
  };
  for (const root of selection.length ? selection : page.children) {
    // Changing a layer inside a copy would override it, so the copy counts instead.
    const copy = ancestors(root)
      .filter((node) => node.type === "INSTANCE")
      .pop();
    if (!copy) walk(root);
    else if (!instances.some(({ id }) => id === copy.id)) instances.push(copy);
  }

  for (const layer of layers) {
    for (const link of findLinks(port, layer)) await take(layer, link);
    if (await breathe()) return undefined;
  }

  // Copies follow their main component when something in it moves. A component
  // can hold copies of others, which follow theirs.
  const inScope = new Map(layers.map((layer) => [layer.id, layer]));
  const mainOf = remember(async (id): Promise<ComponentNode | null> => {
    const main = await copies.get(id)!.getMainComponentAsync();
    return main && inScope.has(main.id) ? main : null;
  });
  const copies = new Map<string, InstanceNode>();
  const getMain = (copy: InstanceNode) => {
    copies.set(copy.id, copy);
    return mainOf(copy.id);
  };
  const mainMoves = remember(async (id): Promise<boolean> => {
    const holds = async (node: SceneNode): Promise<boolean> => {
      if (node.type === "INSTANCE") return follows(node);
      if (withMoves.has(node.id)) return true;
      for (const child of childrenOf(node)) if (await holds(child)) return true;
      return false;
    };
    return holds(inScope.get(id) as SceneNode);
  });
  async function follows(copy: InstanceNode): Promise<boolean> {
    const main = await getMain(copy);
    return !!main && mainMoves(main.id);
  }

  for (const instance of instances) {
    let left = false;
    let someFollow = false;
    const modes: [SceneNode, Link][] = [];
    const look = async (node: SceneNode, parentFollows: boolean, mainHere: boolean): Promise<void> => {
      let following = parentFollows;
      let known = mainHere;
      if (node.type === "INSTANCE") {
        const main = await getMain(node);
        following ||= !!main && (await mainMoves(main.id));
        known ||= !!main;
        someFollow ||= following;
      }
      for (const link of findLinks(port, node)) {
        if (link.kind === "mode") modes.push([node, link]);
        else if (!following && !left) {
          const found = await match(node, link);
          // A main component in the selection already lists what has no match.
          left = found !== "ours" && !(known && ("unmatched" in found || "stuck" in found));
        }
      }
      for (const child of childrenOf(node)) await look(child, following, known);
    };
    await look(instance, false, false);
    if (left) {
      plan.copies.push(instance.name);
      trail.push(instance.id);
    }
    // What follows reads this file's variables from now on, so it needs the
    // same mode here as it has there.
    if (someFollow) for (const [node, link] of modes) await take(node, link);
    if (await breathe()) return undefined;
  }

  // A layer picked out of a Dark frame has to stay dark.
  for (const root of selection) {
    if (ancestors(root).some(({ type }) => type === "INSTANCE")) continue;
    if (root.type === "INSTANCE" && !(await follows(root))) continue;
    for (const link of inheritedModes(root)) await take(root, link, true);
  }
  plan.elsewhere = await countElsewhere(layers, instances, mainMoves);

  return { plan, fingerprint: trail.join("\n"), move: () => moveAll(port, moves) };
}

/** Copies of the main components in `layers` that aren't among what was scanned. */
async function countElsewhere(
  layers: Layer[],
  instances: InstanceNode[],
  mainMoves: (id: string) => Promise<boolean>,
): Promise<number> {
  const scanned = new Set([...layers, ...instances].map(({ id }) => id));
  let count = 0;
  for (const layer of layers) {
    if (layer.type !== "COMPONENT" || !(await mainMoves(layer.id))) continue;
    const all = await layer.getInstancesAsync().catch(() => []);
    count += all.filter(
      (copy) => !scanned.has(copy.id) && !ancestors(copy).some(({ id }) => scanned.has(id)),
    ).length;
  }
  return count;
}

type Move = { layer: Layer; name: string; isText: boolean; move: () => void | Promise<void> };

async function moveAll(port: RelinkPort, moves: Move[]): Promise<RelinkResult> {
  // Text can't change before the fonts it uses now are loaded.
  const families = new Set<string>();
  for (const { layer, isText } of moves) {
    if (!isText) continue;
    try {
      const segments = (layer as TextNode).getStyledTextSegments(["fontName"]);
      for (const { fontName } of segments) families.add(fontName.family);
      const { fontName } = layer as TextNode;
      if (!segments.length && typeof fontName === "object") families.add(fontName.family);
    } catch {
      // Deleted since the scan. Moving it fails below, where it is named.
    }
  }
  await Promise.allSettled([...families].map((family) => port.text.loadFontAsync({ family })));

  const result: RelinkResult = { moved: 0, failures: [] };
  for (const { name, move } of moves) {
    try {
      await move();
      result.moved++;
    } catch (error) {
      const failure = { layer: name, message: messageOf(error) };
      const same = result.failures.some(
        (other) => other.layer === failure.layer && other.message === failure.message,
      );
      if (!same) result.failures.push(failure);
    }
  }
  return result;
}
