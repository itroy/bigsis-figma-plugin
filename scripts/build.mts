import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const TEMPLATE = "src/ui/index.html";
const MARKER = "/* BUNDLE */";

/** Figma needs the panel as one self-contained HTML file, so its script goes inline. */
export function inlineScript(template: string, js: string): string {
  if (template.split(MARKER).length !== 2) {
    throw new Error(`${TEMPLATE} must contain ${MARKER} exactly once`);
  }
  const safe = js.replace(/<\/(script)/gi, "<\\/$1");
  // A function, so "$&" and similar in the code aren't read as replacement patterns.
  return template.replace(MARKER, () => safe);
}

async function bundle(entry: string): Promise<string> {
  const result = await build({
    entryPoints: [path.join(ROOT, entry)],
    bundle: true,
    format: "iife",
    target: "es2017",
    charset: "utf8",
    write: false,
  });
  return result.outputFiles[0]!.text;
}

export async function buildPlugin(outDir: string): Promise<void> {
  const [code, ui, template] = await Promise.all([
    bundle("src/code.ts"),
    bundle("src/ui/main.ts"),
    readFile(path.join(ROOT, TEMPLATE), "utf8"),
  ]);
  await mkdir(outDir, { recursive: true });
  await writeFile(path.join(outDir, "code.js"), code);
  await writeFile(path.join(outDir, "ui.html"), inlineScript(template, ui));
}

if (import.meta.main) await buildPlugin(path.join(ROOT, "dist"));
