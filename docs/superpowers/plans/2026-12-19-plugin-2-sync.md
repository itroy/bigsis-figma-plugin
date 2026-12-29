# Plugin Step 2: Sync Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Compare a token set with the variables in a Figma file, report what would change without writing, then apply it in place.

**Architecture:** `desired.ts` turns a `TokenSet` into collections of Figma-shaped variables. `plan.ts` reads the file and returns a plain, serialisable `SyncPlan`. `apply.ts` makes its own fresh plan and writes only what differs. Both take the Figma variables API as a parameter, so tests pass a strict fake.

**Tech Stack:** TypeScript 7, Vitest. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-19-bigsis-figma-plugin-design.md`, section 2

Troy asked on 2026-12-19 for steps 2 to 4 to be planned and built without stopping for review, locally, with nothing pushed.

## Global Constraints

- Match collections, modes and variables by name. Create or update; never delete, never recreate.
- Aliases are written as aliases. Scopes come from the generator.
- Planning never writes.
- Errors name the token.
- Out of scope: panel UI, fonts, text styles, presets.

## Decisions

| Question | Decision | Why |
|---|---|---|
| Mode name in Primitives and Component | `Value`; but if the file's collection has exactly one mode, use it whatever it's called | A designer may have renamed it; adding a second mode would be wrong |
| A multi-mode collection whose only mode is Figma's default `Mode 1` | Rename it to the first mode we need | That's what a new or empty collection looks like |
| `addMode` fails | Skip that mode, report it, write the rest | Figma limits modes by plan; Starter allows one |
| A variable exists with another type | Leave it, report it, and leave anything that aliases it | Types can't change without recreating |
| Opacity values | `"40%"` becomes 40 | Figma reads number variables bound to opacity as 0 to 100 |
| Letter spacing | Not a variable | Values are percentages; a bound number variable has no percent unit. Step 4 writes them on the text styles |
| Shadows, durations, easings | Skipped | No variable type; shadows are a non-goal |
| Descriptions | Written when the seed has one; otherwise the file's is left alone | Don't wipe a designer's note |
| One variable fails to write | Report it and carry on | One bad variable shouldn't strand the rest |

## Review Focus

1. A Starter-plan file: one mode per collection is written, the others are reported, nothing throws. (Task 2)
2. Applying twice: the second plan is empty, including colours that went through 8-bit conversion. (Task 2)
3. A file with the designer's own variables in a `Primitives` collection: reported as no longer used, never touched. (Task 2)
4. A name that exists with the wrong type, and others aliasing it. (Task 2)
5. Values in modes the designer added are left alone. (Task 2)

## Interfaces

```ts
// src/sync/desired.ts
export type Rgba = { r: number; g: number; b: number; a: number };
export type DesiredValue = { alias: string } | Rgba | number | string; // alias is a variable key
export type DesiredVariable = {
  collection: string; name: string;               // "color/brand/primary/500"
  type: "COLOR" | "FLOAT" | "STRING";
  scopes: readonly VariableScope[]; description?: string;
  values: Record<string, DesiredValue>;           // by mode name
};
export type DesiredCollection = { name: string; modes: readonly string[]; variables: DesiredVariable[] };
export function desiredCollections(tokens: TokenSet): DesiredCollection[];
export const variableKey: (collection: string, name: string) => string; // "Primitives/color/…"

// src/sync/plan.ts
export type VariableRef = { collection: string; name: string };
export type ValueChange = { mode: string; before: string; after: string }; // display text
export type SyncPlan = {
  newCollections: string[];
  newModes: { collection: string; mode: string }[];
  created: VariableRef[];
  changed: (VariableRef & { values: ValueChange[]; details: ("scopes" | "description")[] })[];
  unused: VariableRef[];
  conflicts: (VariableRef & { reason: "type" | "alias" })[];
  unchanged: number;
};
export function planSync(api: VariablesPort, desired: DesiredCollection[]): Promise<SyncPlan>;

// src/sync/apply.ts
export type SyncResult = {
  skippedModes: { collection: string; mode: string }[];
  failures: (VariableRef & { message: string })[];
  variables: ReadonlyMap<string, Variable>; // by variableKey, for step 4's text styles
};
export function applySync(api: VariablesPort, desired: DesiredCollection[]): Promise<SyncResult>;
```

## Tasks

### Task 1: Desired variables from a token set

**Files:** Create `src/sync/desired.ts`; test `tests/sync/desired.test.ts`

- [ ] Failing tests: four collections in order with modes `Value`, `Light/Dark`, `Value`, `Mobile/Tablet/Desktop/Wide`; names use `/`; `#9D48C3` and `#0E111866` convert to RGBA; `"40%"` is 40; aliases become keys such as `Primitives/space/4` and `Semantic/bg/surface`; a grid margin can be an alias in one mode and a number in another; shadows, `other` and letter spacing are absent; every variable has scopes; an alias to something that isn't a variable names the token.
- [ ] Implement, verify with `pnpm typecheck && pnpm test`, commit.

### Task 2: Plan and apply

**Files:** Create `src/sync/plan.ts`, `src/sync/apply.ts`, `tests/support/fake-variables.ts`; test `tests/sync/sync.test.ts`

The fake enforces what Figma does: unique names per collection, values match the variable's type, aliases point at an existing variable of the same type, and an optional mode limit that throws Figma's own message. It counts writes.

- [ ] Failing tests: an empty file plans everything as new and planning writes nothing; apply then plan is empty; re-apply makes zero writes; IDs survive a value change; changing the brand colour changes only the primary ramp; aliases are stored as aliases; unused variables are reported and kept; the five Review Focus cases; a failing write is reported and the rest are written.
- [ ] Implement, verify, commit.
