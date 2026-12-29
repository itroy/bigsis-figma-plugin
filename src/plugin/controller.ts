import { generate, type Settings } from "../generator";
import type { RelinkPort } from "../relink/relink";
import { messageOf } from "../sync/apply";
import { variableKey } from "../sync/desired";
import { applyFile, planFile, type FilePort } from "../sync/file";
import type { Preview, ToPanel, ToPlugin } from "./messages";
import { createRelinker } from "./relinker";
import { loadSettings, saveSettings, type DataHost } from "./storage";

/** The parts of Figma the plugin uses, passed in so tests can stand in for them. */
export type Host = FilePort & RelinkPort & {
  root: DataHost;
  post: (message: ToPanel) => void;
  commitUndo: () => void;
};

export type Controller = {
  receive: (message: ToPlugin) => Promise<void>;
  selectionChanged: () => void;
};

export function createController(host: Host): Controller {
  const relinker = createRelinker(host);
  let preview: ({ id: number; settings: Settings } & Preview) | undefined;
  let fonts: FontName[] | undefined;
  /** Modes Figma's plan doesn't allow. Not worth offering again until the panel reopens. */
  const refusedModes = new Set<string>();

  /** Read again each time the panel opens, since fonts can be installed in between. */
  async function readFonts(): Promise<FontName[]> {
    const available = await host.text.listAvailableFontsAsync();
    return (fonts = available.map(({ fontName }) => fontName));
  }

  async function makePreview(id: number, settings: Settings): Promise<Preview> {
    const plan = await planFile(host, generate(settings), fonts ?? (await readFonts()));
    plan.newModes = plan.newModes.filter(
      ({ collection, mode }) => !refusedModes.has(variableKey(collection, mode)),
    );
    const unsaved = JSON.stringify(settings) !== JSON.stringify(loadSettings(host.root));
    preview = { id, settings, plan, unsaved };
    return { plan, unsaved };
  }

  async function apply(id: number, settings: Settings): Promise<void> {
    try {
      const { skippedModes, failures } = await applyFile(
        host,
        generate(settings),
        fonts ?? (await readFonts()),
      );
      for (const { collection, mode } of skippedModes) refusedModes.add(variableKey(collection, mode));
      saveSettings(host.root, settings);
      host.commitUndo();
      host.post({ type: "applied", id, ...(await makePreview(id, settings)), skippedModes, failures });
    } catch (error) {
      // Part of it may be written, so keep it undoable and show what is left.
      host.commitUndo();
      const retry = await makePreview(id, settings);
      host.post({ type: "error", id, message: messageOf(error), retry });
    }
  }

  async function handle(message: ToPlugin): Promise<void> {
    if (message.type === "ready") {
      refusedModes.clear();
      host.post({ type: "init", settings: loadSettings(host.root) });
      const families = new Set((await readFonts()).map(({ family }) => family));
      host.post({ type: "fonts", families: [...families].sort((a, b) => a.localeCompare(b)) });
      return;
    }
    if (message.type === "watch-links") return relinker.preview();
    const { id } = message;
    if (message.type === "relink") return relinker.relink(id);
    if (message.type === "preview") {
      preview = undefined;
      host.post({ type: "preview", id, ...(await makePreview(id, message.settings)) });
      return;
    }

    // Only what the designer has seen can be applied.
    if (preview?.id !== id) return;
    const { settings, plan: seen } = preview;
    const now = await makePreview(id, settings);
    if (JSON.stringify(now.plan) !== JSON.stringify(seen)) host.post({ type: "preview", id, ...now });
    else await apply(id, settings);
  }

  // One thing at a time, so a preview never reads a half-changed file.
  let queue = Promise.resolve();
  const enqueue = (job: () => Promise<void>, failed: (error: unknown) => void) =>
    (queue = queue.then(job).catch(failed));
  const relinkFailed = (error: unknown) =>
    host.post({ type: "relink-error", message: messageOf(error) });

  let willLook = false;
  return {
    receive(message) {
      if (message.type === "watch-links") relinker.watch(message.on);
      return enqueue(
        () => handle(message),
        (error) => {
          if (message.type === "watch-links" || message.type === "relink") return relinkFailed(error);
          const id = message.type === "ready" ? undefined : message.id;
          host.post({ type: "error", ...(id !== undefined && { id }), message: messageOf(error) });
        },
      );
    },
    selectionChanged() {
      // Clicking through layers quickly only needs a look at the last one.
      if (!relinker.isWatching()) return;
      relinker.outdate();
      if (willLook) return;
      willLook = true;
      setTimeout(() => {
        // Still "will look" while it waits its turn, so at most one is waiting.
        void enqueue(() => {
          willLook = false;
          return relinker.preview();
        }, relinkFailed);
      }, 150);
    },
  };
}
