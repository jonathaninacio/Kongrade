/**
 * The parts of the project that must not know each other.
 * - Kongrade Patcher is an app of its own, which some users install alone. So the core (core/) and the patcher
 *   (patcher/) never import the editor (editor/).
 * - The core imports no package.
 * - The shared components (ui/) import neither app, so the patcher can use them without the editor.
 * The test looks at all the relative paths that are written in the code.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** The files of code of a folder and of its folders. There are none when the folder does not exist. */
function codeFiles(folder: string): string[] {
  const top = join(root, folder);
  if (!existsSync(top)) {
    return [];
  }
  return readdirSync(top, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(ts|cts|mts|js|cjs|mjs)$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name));
}

/** The folder of the project ("core", "editor"…) where a relative path leads. */
function folderReached(file: string, path: string): string {
  return relative(root, resolve(dirname(file), path)).split(sep)[0] ?? "";
}

/** The relative paths written in a file ("./x", "../y"), and the packages that it imports. */
function pathsOf(file: string): { relativePaths: string[]; packages: string[] } {
  // The comments do not count, because they can give a path as an example, such as "../../Windows/x".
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
  // There is only one connection. The editor talks with its own AI server through a named pipe of this computer
  // ("node:net").
  const linked = ["editor/main/aiLink.ts", "editor/ai/windowLink.ts"];
  // Only one address is opened in the browser of the user: the page of the project, from About (core/about/about.ts).
  const projectPage = /onRequest\("openProjectPage", \(\) => shell\.openExternal\(PROJECT_PAGE\)\);/;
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
    const readMain = (name: string): string => readFileSync(join(root, app, "main", name), "utf-8");
    const window = readMain("window.ts");
    for (const setting of [
      "contextIsolation: true",
      "sandbox: true",
      "nodeIntegration: false",
      "spellcheck: false",
      `keepLocal(window.webContents.session, projectRoot, "${app}")`,
      "window.loadURL(PAGE)",
      "will-navigate",
      'action: "deny"',
    ]) {
      assert.ok(window.includes(setting), `${app}/main/window.ts: ${setting}`);
    }
    const programFiles = [join(root, app, "main.ts"), ...codeFiles(join(app, "main"))];
    assert.ok(programFiles.length > 5);
    for (const file of programFiles) {
      const text = readFileSync(file, "utf-8");
      const name = basename(file);
      assert.equal(text.match(/new BrowserWindow\(/g)?.length ?? 0, name === "window.ts" ? 1 : 0, `${name}: another window would not have these settings`);
      // Every request of the page goes through the check of who asks (core/app/pageRequests.ts).
      assert.equal(text.match(/\bipcMain\b/g)?.length ?? 0, name === "requests.ts" ? 2 : 0, `${name}: ipcMain is only given to ownPageRequests`);
      // What developers set by the environment does nothing in an installed app: only developerSetting reads it.
      assert.ok(
        name === "program.ts" || !/process\.env\[/.test(text.replace('process.env["APPIMAGE"]', "")),
        `${name}: developerSetting reads the environment`,
      );
    }
    assert.match(readMain("program.ts"), /app\.isPackaged \? undefined : process\.env\[name\]/);
  }
});

const FILES_THAT_RUN_PROGRAMS: readonly string[] = [
  "core/app/gameProgram.ts",
  "editor/ai/appLinks/runCommand.ts",
  "editor/main/inGameTests.ts",
  "patcher/main/openLibrary.ts",
];

test("a program is run only by its whole path", () => {
  for (const file of ["core", "editor", "patcher", "ui"].flatMap(codeFiles)) {
    const text = readFileSync(file, "utf-8");
    // Windows would look for "tasklist" in the current folder too, where a stranger can have put a file of this
    // name.
    assert.doesNotMatch(text, /\b(?:execFile|spawn|exec|execSync|spawnSync|execFileSync|fork)\(\s*["'`]/, relative(root, file));
    const path = relative(root, file).replaceAll("\\", "/");
    assert.ok(!/from "node:child_process"/.test(text) || FILES_THAT_RUN_PROGRAMS.includes(path), path);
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
