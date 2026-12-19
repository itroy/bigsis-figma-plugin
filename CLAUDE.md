# CLAUDE.md — BIGSIS Figma Plugin

Read docs/superpowers/specs/2026-12-19-bigsis-figma-plugin-design.md before
starting any work. It says what this plugin does, what's in scope now and what
isn't. If a request conflicts with the spec, stop and ask. Don't work around it.

This repo is separate from the `bigsis` monorepo. Don't import from it or
change it.

## How we work
- Follow the Superpowers workflow for every change: worktree → plan → build
  with tests first → review → pull request. The design is approved, so skip
  brainstorming unless a change needs a new design.
- Never commit to main. Every change goes through a pull request.
- One piece of work per branch. If a task grows, stop and propose splitting it.
- Ask before adding a new dependency. Say what it's for and what the
  alternative is.
- If you find something wrong that you weren't asked to fix, record it in
  docs/notes/ instead of fixing it on the side.

## Stack
- TypeScript everywhere. Node 24. pnpm.
- Figma Plugin API only. No Figma REST API, no third-party plugins, no local
  server.

## Commands
- Install: `pnpm install`
- Test: `pnpm test` (one file: `pnpm test tests/seed.test.ts`)
- Type check: `pnpm typecheck`
- Build: `pnpm build` (writes `dist/code.js` and `dist/ui.html`)
- Load in Figma: run `pnpm build`, then in the Figma desktop app open a design
  file and choose Plugins → Development → Import plugin from manifest…, and
  pick this repo's `manifest.json`. Import once; after later builds, just run
  the plugin again.

## Rules
- Token values live only in the seed files and the generator. The panel and
  sync code never type in a value.
- The generator is a pure function: settings in, token set out. No file access,
  no Figma API.
- Never delete and recreate a variable or style to update it. Match by name and
  update. Never delete anything silently; flag it.
- Nothing is written to the Figma file until the designer has seen the change
  preview and pressed Apply.
- Structure is exact: which columns a span covers is never rounded. A fraction
  that doesn't fit a mode (e.g. thirds on a 4-column grid) falls back to full
  width, and the fallback is always shown.
- Rounding is declared: font sizes to the nearest whole pixel; margins may be
  half pixels; nothing else is rounded. Rules live in one place.
- Errors must say where the problem is: name the setting or the token.
- Token format is DTCG ($value / $type).

## Writing
- Troy writes all user-facing content: panel labels, messages, README and docs
  copy. Use clearly marked placeholders (TODO-TROY) instead of writing it.
