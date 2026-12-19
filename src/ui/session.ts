import { generate, SettingError, type Settings, type TokenSet } from "../generator";
import type { ToPanel, ToPlugin } from "../plugin/messages";
import type { SyncResult } from "../sync/apply";
import { needsApply, type FilePlan } from "../sync/file";

export type SessionState = {
  /** As typed, so possibly invalid. Missing until the plugin answers. */
  settings?: Settings;
  /** From the last settings that were valid. */
  output?: TokenSet;
  error?: SettingError;
  plan?: FilePlan;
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
  apply: () => void;
  canApply: () => boolean;
  receive: (message: ToPanel) => void;
};

/** Long enough to skip the keystrokes in between, short enough to feel live. */
const PREVIEW_DELAY = 200;

export const countChanges = (plan: FilePlan) => ({
  changed:
    plan.changed.reduce((sum, { values }) => sum + Math.max(values.length, 1), 0) +
    plan.textStyles.changed.length,
  created: plan.created.length + plan.newModes.length + plan.textStyles.created.length,
  unused: plan.unused.length,
});

/** The panel's state, without any DOM. */
export function createSession(post: (message: ToPlugin) => void, onChange: () => void): Session {
  let state: SessionState = { busy: "loading" };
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
    const { output, plan, families } = state;
    try {
      const next = generate(settings);
      set({ settings, output: next, plan, families, busy: "previewing" });
      timer = setTimeout(() => post({ type: "preview", id, settings }), PREVIEW_DELAY);
    } catch (error) {
      if (!(error instanceof SettingError)) throw error;
      set({ settings, output, plan, families, error });
    }
  }

  const canApply = () =>
    !state.busy && !state.error && !state.failure && !!state.plan && needsApply(state.plan);

  return {
    get state() {
      return state;
    },
    start: () => post({ type: "ready" }),
    edit(change) {
      if (state.settings) update({ ...state.settings, ...change });
    },
    canApply,
    apply() {
      if (!canApply()) return;
      set({ ...state, busy: "applying", fileChanged: false });
      post({ type: "apply", id: latest });
    },
    receive(message) {
      if (message.type === "init") {
        update(message.settings);
      } else if (message.type === "fonts") {
        set({ ...state, families: message.families });
      } else if (message.type === "error") {
        set({ ...state, busy: undefined, failure: message.message });
      } else if (message.id === latest) {
        const { plan } = message;
        if (message.type === "applied") {
          const { skippedModes, failures } = message;
          set({ ...state, plan, busy: undefined, result: { skippedModes, failures } });
        } else {
          set({ ...state, plan, busy: undefined, fileChanged: state.busy === "applying" });
        }
      }
    },
  };
}
