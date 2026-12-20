import {
  DEFAULT_SETTINGS,
  EARLIER_SLOT_DEFAULTS,
  generate,
  OTHER_SLOTS,
  SettingError,
  type Settings,
} from "../generator";

export type DataHost = Pick<DocumentNode, "getSharedPluginData" | "setSharedPluginData">;

// Shared rather than private data: private data is tied to the plugin's ID, so
// settings saved before the plugin gets its final ID would be lost.
const NAMESPACE = "bigsis";
const KEY = "settings";
/** Version 1 saved all four slot colours, changed or not. From 2, only those set by hand. */
const VERSION = 2;

export function saveSettings(root: DataHost, settings: Settings): void {
  root.setSharedPluginData(NAMESPACE, KEY, JSON.stringify({ version: VERSION, settings }));
}

type Saved = { version?: number; settings?: Partial<Settings> };

function parse(text: string): Saved {
  try {
    return (JSON.parse(text) as Saved | null) ?? {};
  } catch {
    return {};
  }
}

/** The slot colours set by hand. */
function slotsByHand({ version = 1, settings }: Saved): Settings["slotColours"] {
  const saved = settings?.slotColours ?? {};
  const slots = OTHER_SLOTS.filter((slot) => {
    const untouched = String(saved[slot]).toUpperCase() === EARLIER_SLOT_DEFAULTS[slot];
    return saved[slot] !== undefined && !(version < 2 && untouched);
  });
  return Object.fromEntries(slots.map((slot) => [slot, saved[slot]]));
}

/** Anything missing or broken in the file goes back to its default. */
export function loadSettings(root: DataHost): Settings {
  const file = parse(root.getSharedPluginData(NAMESPACE, KEY));
  const saved = file.settings ?? {};
  const settings = {
    brandColour: saved.brandColour ?? DEFAULT_SETTINGS.brandColour,
    slotColours: slotsByHand(file),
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
