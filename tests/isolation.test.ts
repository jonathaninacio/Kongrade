/**
 * Kongrade Patcher is a separate app, installed alone on some machines:
 * the core (core/) and the patcher (patcher/) must never import the editor (editor/), and the core uses no
 * package (no window, no 3D). The design charter both apps share (ui/: tokens, components, icons) stands alone, so the
 * patcher can use it without the editor. Every relative path in their code is checked, imports and the rest.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** The code files below a folder of the project (none when it does not exist yet). */
function codeFiles(folder: string): string[] {
  const top = join(root, folder);
  if (!existsSync(top)) {
    return [];
  }
  return readdirSync(top, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(ts|cts|mts|js|cjs|mjs)$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name));
}

/** The project folder ("core", "editor"…) that a relative path in a file leads to. */
function folderReached(file: string, path: string): string {
  return relative(root, resolve(dirname(file), path)).split(sep)[0] ?? "";
}

/** Every relative path written in a file ("./x", "../y") and every package it imports. */
function pathsOf(file: string): { relativePaths: string[]; packages: string[] } {
  // The comments are left out: they may quote a path as an example ("../../Windows/x", a refused zip name).
  const text = readFileSync(file, "utf-8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const relativePaths = [...text.matchAll(/["'](\.{1,2}\/[^"'\n]*)["']/g)].map((match) => match[1] ?? "");
  const imports = /^\s*(?:import|export)\b[^;]*?\bfrom\s*["']([^"'.][^"']*)["']|\bimport\(\s*["']([^"'.][^"']*)["']/gm;
  const packages = [...text.matchAll(imports)]
    .map((match) => match[1] ?? match[2] ?? "")
    .filter((name) => !name.startsWith("node:"));
  return { relativePaths, packages };
}

test("the core reaches only the core, and imports no package", () => {
  const files = codeFiles("core");
  assert.ok(files.length > 40);
  for (const file of files) {
    const { relativePaths, packages } = pathsOf(file);
    for (const path of relativePaths) {
      assert.equal(folderReached(file, path), "core", `${relative(root, file)} reaches "${path}", outside the core`);
    }
    assert.deepEqual(packages, [], `${relative(root, file)} imports a package`);
  }
});

test("the patcher reaches only itself, the core and the shared charter, never the editor", () => {
  for (const file of codeFiles("patcher")) {
    for (const path of pathsOf(file).relativePaths) {
      assert.ok(["core", "patcher", "ui"].includes(folderReached(file, path)), `${relative(root, file)} reaches "${path}"`);
    }
  }
});

test("no app goes online, and none turns a text into code", () => {
  // The only connection is between the editor and its own AI server, through a named pipe of this computer ("node:net").
  const linked = ["editor/main.ts", "editor/ai/mcpServer.ts"];
  // The only address given to the user's browser is the project's page, written in core/about/about.ts (a click in About).
  const projectPage = /onRequest\("(?:viewer|patcher):openProjectPage", \(\) => shell\.openExternal\(PROJECT_PAGE\)\);/;
  for (const file of ["core", "editor", "patcher", "ui"].flatMap(codeFiles)) {
    const name = relative(root, file).replaceAll("\\", "/");
    const text = readFileSync(file, "utf-8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(projectPage, "");
    assert.doesNotMatch(text, /["']node:(?:https?|http2|dgram|tls|dns)["']|\bfetch\(|XMLHttpRequest|WebSocket|openExternal/, `${name} reaches the network`);
    assert.ok(linked.includes(name) || !/["']node:net["']/.test(text), `${name} opens a connection`);
    assert.doesNotMatch(text, /\beval\(|new Function\(|innerHTML|outerHTML|insertAdjacentHTML|document\.write/, `${name} turns a text into code or page`);
  }
});

test("both windows are closed to the outside", () => {
  for (const app of ["editor", "patcher"]) {
    const main = readFileSync(join(root, app, "main.ts"), "utf-8");
    for (const setting of ["contextIsolation: true", "sandbox: true", "nodeIntegration: false", "spellcheck: false", `keepLocal(window.webContents.session, projectRoot, "${app}")`, "window.loadURL(PAGE)", "will-navigate", 'action: "deny"']) {
      assert.ok(main.includes(setting), `${app}/main.ts: ${setting}`);
    }
    // Every request of the page goes through the check of who asks (ownPageRequests).
    assert.equal(main.match(/\bipcMain\b/g)?.length, 2, `${app}/main.ts: ipcMain is imported, then given to ownPageRequests only`);
    // What developers set by the environment for their checks does nothing in an installed app.
    assert.doesNotMatch(main, /process\.env\["BNZ_(?!(?:VIEWER|PATCHER)_CAPTURE_)/, `${app}/main.ts: checksSetting reads it`);
  }
});

test("a program is run only by its whole path", () => {
  for (const file of ["core", "editor", "patcher", "ui"].flatMap(codeFiles)) {
    const text = readFileSync(file, "utf-8");
    // "tasklist" alone would also be looked for in the current folder, where a stranger's file may lie.
    assert.doesNotMatch(text, /\b(?:execFile|spawn|exec|execSync|spawnSync|execFileSync|fork)\(\s*["'`]/, relative(root, file));
    assert.ok(!/from "node:child_process"/.test(text) || ["editor/main.ts", "patcher/main.ts", "editor/ai/aiAppLinks.ts"].includes(relative(root, file).replaceAll("\\", "/")), relative(root, file));
  }
});

test("the shared charter reaches only itself, and imports no package", () => {
  const files = codeFiles("ui");
  assert.ok(files.length >= 2);
  for (const file of files) {
    const { relativePaths, packages } = pathsOf(file);
    for (const path of relativePaths) {
      assert.equal(folderReached(file, path), "ui", `${relative(root, file)} reaches "${path}", outside the charter`);
    }
    assert.deepEqual(packages, [], `${relative(root, file)} imports a package`);
  }
});
