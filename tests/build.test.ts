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
  vm.runInNewContext(code, { __html__: "<panel>", figma: { showUI, ui, variables: {}, root: {} } });
  expect(showUI).toHaveBeenCalledWith("<panel>", { width: 380, height: 720, themeColors: true });
  expect(ui.onmessage).toBeTypeOf("function");
});

test("ui.html shows the panel heading and nothing else", () => {
  const body = /<body>([\s\S]*)<\/body>/.exec(html)?.[1] ?? "";
  const script = /^\s*<script>([\s\S]*)<\/script>\s*$/.exec(body)?.[1];
  expect(script, "the body holds only the panel script").toBeDefined();

  const appended: unknown[] = [];
  const document = {
    createElement: (tag: string) => ({ tag, textContent: "" }),
    body: { append: (...nodes: unknown[]) => appended.push(...nodes) },
  };
  vm.runInNewContext(script!, { document });
  expect(appended).toEqual([{ tag: "h1", textContent: "BIGSIS Design System" }]);
});

test("ui.html loads nothing external", () => {
  expect(html).not.toMatch(/\b(src|href)=/);
  expect(html).not.toContain("/* BUNDLE */");
});

test("inlineScript keeps $& and </script> in panel code intact", () => {
  const out = inlineScript("<script>/* BUNDLE */</script>", 'a("$&</script>")');
  expect(out).toBe('<script>a("$&<\\/script>")</script>');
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
