import { DEFAULT_SETTINGS, generate, SettingError, type Settings } from "../generator";

export type DataHost = Pick<DocumentNode, "getSharedPluginData" | "setSharedPluginData">;

// Shared rather than private data: private data is tied to the plugin's ID, so
// settings saved before the plugin gets its final ID would be lost.
const NAMESPACE = "bigsis";
const KEY = "settings";
const VERSION = 1;

export function saveSettings(root: DataHost, settings: Settings): void {
  root.setSharedPluginData(NAMESPACE, KEY, JSON.stringify({ version: VERSION, settings }));
}

function parse(saved: string): Partial<Settings> {
  try {
    return (JSON.parse(saved) as { settings?: Partial<Settings> } | null)?.settings ?? {};
  } catch {
    return {};
  }
}

/** Anything missing or broken in the file goes back to its default. */
export function loadSettings(root: DataHost): Settings {
  const saved = parse(root.getSharedPluginData(NAMESPACE, KEY));
  const settings = {
    brandColour: saved.brandColour ?? DEFAULT_SETTINGS.brandColour,
    slotColours: { ...DEFAULT_SETTINGS.slotColours, ...saved.slotColours },
    baseline: saved.baseline ?? DEFAULT_SETTINGS.baseline,
    fonts: { ...DEFAULT_SETTINGS.fonts, ...saved.fonts },
    viewports: { ...DEFAULT_SETTINGS.viewports, ...saved.viewports },
  };
  // Each pass resets the one setting the error names, e.g. "viewports.Mobile".
  for (;;) {
    try {
      // Generating is the only full check: some widths are too narrow for their grid.
      generate(settings);
      return settings;
    } catch (error) {
      if (!(error instanceof SettingError)) throw error;
      const [group, part] = error.setting.split(".") as [keyof Settings, string?];
      const defaults = DEFAULT_SETTINGS[group];
      const value = part ? { ...Object(settings[group]), [part]: Object(defaults)[part] } : defaults;
      Object.assign(settings, { [group]: value });
    }
  }
}
