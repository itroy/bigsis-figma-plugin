import { generate, SettingError, type BrandSlot, type Settings, type TokenSet } from "../generator";
import type { ToPanel, ToPlugin } from "../plugin/messages";
import type { SyncResult } from "../sync/apply";
import { needsApply, type FilePlan } from "../sync/file";

/** Which brand slot the panel draws with. Never saved, and never part of a change. */
export type Look = { scale: BrandSlot; grid: BrandSlot };

export type SessionState = {
  look: Look;
  /** As typed, so possibly invalid. Missing until the plugin answers. */
  settings?: Settings;
  /** From the last settings that were valid. */
  output?: TokenSet;
  error?: SettingError;
  plan?: FilePlan;
  /** The settings differ from the ones saved in the file. */
  unsaved?: boolean;
  /** The font families to pick from. Missing until Figma has listed them. */
  families?: string[];
  busy?: "loading" | "previewing" | "applying";
  /** From the last Apply, until the next edit. */
  result?: Pick<SyncResult, "skippedModes" | "failures">;
  /** Apply was held back because the file no longer matched the preview. */
  fileChanged?: boolean;
  /** Something unexpected went wrong in the plugin. */
  failure?: string;
};

export type Session = {
  state: SessionState;
  start: () => void;
  edit: (change: Partial<Settings>) => void;
  show: (change: Partial<Look>) => void;
  apply: () => void;
  canApply: () => boolean;
  receive: (message: ToPanel) => void;
};

/** Long enough to skip the keystrokes in between, short enough to feel live. */
const PREVIEW_DELAY = 200;

export const countChanges = (plan: FilePlan) => ({
  changed:
    plan.changed.reduce(
      (sum, { renamedFrom, values, details }) =>
        sum + (renamedFrom ? 1 : 0) + values.length + details.length,
      0,
    ) +
    plan.textStyles.changed.length +
    plan.textStyles.reordered.length,
  created: plan.created.length + plan.newModes.length + plan.textStyles.created.length,
  unused: plan.unused.length,
});

/** The panel's state, without any DOM. */
export function createSession(post: (message: ToPlugin) => void, onChange: () => void): Session {
  let state: SessionState = { look: { scale: "primary", grid: "primary" }, busy: "loading" };
  // Every edit takes a new ID at once, so an answer to an older one is ignored.
  let latest = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const set = (next: SessionState) => {
    state = next;
    onChange();
  };

  function update(settings: Settings): void {
    clearTimeout(timer);
    const id = ++latest;
    const { look, output, plan, families } = state;
    try {
      const next = generate(settings);
      set({ look, settings, output: next, plan, families, busy: "previewing" });
      timer = setTimeout(() => post({ type: "preview", id, settings }), PREVIEW_DELAY);
    } catch (error) {
      if (!(error instanceof SettingError)) throw error;
      set({ look, settings, output, plan, families, error });
    }
  }

  const canApply = () =>
    !state.busy && !state.error && !!state.plan && (needsApply(state.plan) || !!state.unsaved);

  return {
    get state() {
      return state;
    },
    start: () => post({ type: "ready" }),
    edit(change) {
      if (state.settings) update({ ...state.settings, ...change });
    },
    show(change) {
      set({ ...state, look: { ...state.look, ...change } });
    },
    canApply,
    apply() {
      if (!canApply()) return;
      set({ ...state, busy: "applying", fileChanged: false, failure: undefined });
      post({ type: "apply", id: latest });
    },
    receive(message) {
      if (message.type === "init") {
        update(message.settings);
      } else if (message.type === "fonts") {
        set({ ...state, families: message.families });
      } else if (
        message.type === "links" ||
        message.type === "relinked" ||
        message.type === "relink-error"
      ) {
        return; // For the relink tab.
      } else if (message.type === "error") {
        const { id, message: failure, retry } = message;
        if (id !== undefined && id !== latest) return;
        // Without a fresh plan there is nothing the designer could safely apply.
        const left = { plan: retry?.plan, unsaved: retry?.unsaved };
        set({ ...state, ...left, busy: undefined, fileChanged: false, failure });
      } else {
        const { type, id, plan, unsaved } = message;
        const result =
          type === "applied"
            ? { skippedModes: message.skippedModes, failures: message.failures }
            : state.result;
        if (id === latest) {
          const fileChanged = type === "preview" && state.busy === "applying";
          set({ ...state, plan, unsaved, result, fileChanged, busy: undefined, failure: undefined });
        } else if (type === "applied") {
          // Edited while applying: the plan is out of date, but what went wrong isn't.
          set({ ...state, result });
        }
      }
    },
  };
}
