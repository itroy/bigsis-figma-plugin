import type { Session, SessionState } from "./session";

/** Built once, then updated in place, so typing never loses focus. */
export type Section = { node: HTMLElement; update: (state: SessionState) => void };
export type MakeSection = (session: Session) => Section;
