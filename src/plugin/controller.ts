import { generate, type Settings } from "../generator";
import { applyFile, planFile, type FilePlan, type FilePort } from "../sync/file";
import type { ToPanel, ToPlugin } from "./messages";
import { loadSettings, saveSettings, type DataHost } from "./storage";

/** The parts of Figma the plugin uses, passed in so tests can stand in for them. */
export type Host = FilePort & {
  root: DataHost;
  post: (message: ToPanel) => void;
  commitUndo: () => void;
};

export function createController(host: Host): { receive: (message: ToPlugin) => Promise<void> } {
  let preview: { id: number; settings: Settings; plan: FilePlan } | undefined;

  let fonts: FontName[] | undefined;

  /** Read again each time the panel opens, since fonts can be installed in between. */
  async function readFonts(): Promise<FontName[]> {
    const available = await host.text.listAvailableFontsAsync();
    return (fonts = available.map(({ fontName }) => fontName));
  }

  const planFor = async (settings: Settings) =>
    planFile(host, generate(settings), fonts ?? (await readFonts()));

  async function handle(message: ToPlugin): Promise<void> {
    if (message.type === "ready") {
      host.post({ type: "init", settings: loadSettings(host.root) });
      const families = new Set((await readFonts()).map(({ family }) => family));
      host.post({ type: "fonts", families: [...families].sort((a, b) => a.localeCompare(b)) });
      return;
    }
    if (message.type === "preview") {
      const { id, settings } = message;
      preview = undefined;
      const plan = await planFor(settings);
      preview = { id, settings, plan };
      host.post({ type: "preview", id, plan });
      return;
    }

    // Only what the designer has seen can be applied.
    if (preview?.id !== message.id) return;
    const { id, settings } = preview;
    const plan = await planFor(settings);
    if (JSON.stringify(plan) !== JSON.stringify(preview.plan)) {
      preview = { id, settings, plan };
      host.post({ type: "preview", id, plan });
      return;
    }
    const { skippedModes, failures } = await applyFile(
      host,
      generate(settings),
      fonts ?? (await readFonts()),
    );
    saveSettings(host.root, settings);
    host.commitUndo();
    preview = { id, settings, plan: await planFor(settings) };
    host.post({ type: "applied", id, plan: preview.plan, skippedModes, failures });
  }

  // One message at a time, so a preview never reads a half-applied file.
  let queue = Promise.resolve();
  return {
    receive(message) {
      queue = queue
        .then(() => handle(message))
        .catch((error: unknown) => {
          host.post({ type: "error", message: error instanceof Error ? error.message : String(error) });
        });
      return queue;
    },
  };
}
