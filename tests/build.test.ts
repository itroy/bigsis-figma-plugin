import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import vm from "node:vm";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import manifest from "../manifest.json";
import { buildPlugin, inlineScript } from "../scripts/build.mts";

let outDir: string;
let code: string;
let html: string;

beforeAll(async () => {
  outDir = await mkdtemp(path.join(tmpdir(), "bigsis-build-"));
  await buildPlugin(outDir);
  code = await readFile(path.join(outDir, "code.js"), "utf8");
  html = await readFile(path.join(outDir, "ui.html"), "utf8");
});

afterAll(() => rm(outDir, { recursive: true, force: true }));

test("code.js opens the panel with the built HTML and listens to it", () => {
  const showUI = vi.fn();
  const ui: { onmessage?: unknown } = {};
  vm.runInNewContext(code, { __html__: "<panel>", figma: { showUI, ui, on: () => {}, variables: {}, root: {} } });
  expect(showUI).toHaveBeenCalledWith("<panel>", { width: 380, height: 720, themeColors: true });
  expect(ui.onmessage).toBeTypeOf("function");
});

test("ui.html holds one style block and one script, and loads nothing external", () => {
  expect(html.match(/<style>/g)).toHaveLength(1);
  expect(html.match(/<script>/g)).toHaveLength(1);
  expect(html).not.toMatch(/<(link|img|iframe)\b|<script [^>]*src=|@import|url\(\s*["']?https?:/);
  expect(html).not.toContain("/* BUNDLE */");
  expect(html).not.toContain("/* STYLES */");
});

test("ui.html is titled with the panel heading", () => {
  expect(html).toContain("BIGSIS Design System");
});

test("inlineScript keeps $& and </script> in panel code intact", () => {
  const out = inlineScript("<script>/* BUNDLE */</script>", 'a("$&</script>")');
  expect(out).toBe('<script>a("$&<\\/script>")</script>');
});

// The HTML parser would otherwise stop looking for the end of the script.
test("inlineScript defuses <!-- in panel code", () => {
  const out = inlineScript("<script>/* BUNDLE */</script>", 'a("<!--<script>")');
  expect(out).toBe('<script>a("<\\!--<script>")</script>');
});

test("inlineScript names the file when the marker is missing", () => {
  expect(() => inlineScript("<p></p>", "x")).toThrow("src/ui/index.html");
});

test("manifest points at the build output and blocks network access", () => {
  expect(manifest).toMatchObject({
    main: "dist/code.js",
    ui: "dist/ui.html",
    editorType: ["figma"],
    documentAccess: "dynamic-page",
    networkAccess: { allowedDomains: ["none"] },
  });
});
