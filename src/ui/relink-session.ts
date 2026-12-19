import type { ToPanel, ToPlugin } from "../plugin/messages";
import type { RelinkPlan, RelinkResult } from "../relink/relink";

export type RelinkState = {
  open: boolean;
  /** The preview on screen. */
  id?: number;
  plan?: RelinkPlan;
  busy?: "scanning" | "relinking";
  /** From the last press, until the next preview. */
  result?: RelinkResult;
  /** The press was held back because the layers no longer matched the preview. */
  changed?: boolean;
  failure?: string;
  /** Layers the last press couldn't change. Kept until the next press. */
  failures?: RelinkResult["failures"];
};

export type RelinkSession = {
  state: RelinkState;
  open: () => void;
  close: () => void;
  relink: () => void;
  canRelink: () => boolean;
  receive: (message: ToPanel) => void;
};

export const countLinks = ({ variables, textStyles, modes }: RelinkPlan) =>
  variables + textStyles + modes;

/** The relink tab's state, without any DOM. */
export function createRelinkSession(
  post: (message: ToPlugin) => void,
  onChange: () => void,
): RelinkSession {
  let state: RelinkState = { open: false };
  const set = (next: RelinkState) => {
    state = next;
    onChange();
  };
  const canRelink = () => !state.busy && !!state.plan && countLinks(state.plan) > 0;

  return {
    get state() {
      return state;
    },
    /** Also looks again when the tab is already open, for example after an undo. */
    open() {
      if (state.busy) return;
      set({ ...state, open: true, busy: "scanning" });
      post({ type: "watch-links", on: true });
    },
    close() {
      if (!state.open) return;
      set({ open: false, failures: state.failures });
      post({ type: "watch-links", on: false });
    },
    canRelink,
    relink() {
      if (!canRelink() || state.id === undefined) return;
      set({ ...state, busy: "relinking", changed: false, result: undefined, failures: undefined });
      post({ type: "relink", id: state.id });
    },
    receive(message) {
      if (message.type === "relinked" && message.result.failures.length) {
        state = { ...state, failures: message.result.failures };
      }
      const { open, failures } = state;
      if (!open) return;
      if (message.type === "links") {
        const { id, plan, changed } = message;
        set({ open, id, plan, changed, failures });
      } else if (message.type === "relinked") {
        const { id, plan, result } = message;
        set({ open, id, plan, result, changed: false, failures });
      } else if (message.type === "relink-error") {
        // Without a fresh preview there is nothing the designer could safely press.
        set({ open, failure: message.message, failures });
      }
    },
  };
}
