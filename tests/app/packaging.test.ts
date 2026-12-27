/** The packages hold all the files of the program, and nothing else (packaging/). */

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, posix, relative, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { asarFiles } from "../../packaging/finish.ts";
import { isProgramFile, programProblems } from "../../packaging/programFiles.ts";
import { missingFiles } from "../../packaging/reachedFiles.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (path: string): string => readFileSync(join(root, path), "utf-8");

/** The files that the recipe of the packages takes, as it writes them: "build/**\/*". */
function takenByRecipe(): string[] {
  const [, list = ""] = /^files:\n((?: .*\n)+)/m.exec(read("packaging/electron-builder.yml").replaceAll("\r", "")) ?? [];
  return [...list.matchAll(/^ {2}- "?([^"\n:!]+)"?$/gm)].map(([, pattern = ""]) => pattern);
}

test("a personal file, a draft or a backup never goes in the program", () => {
  for (const path of [
    "local-settings.json",
    "start-editor.log",
    "tools/buildMod.ts",
    "tests/isolation.test.ts",
    "docs/DEVELOPER.md",
    "editor/main.ts",
    "editor/renderer/index.html.bak-old",
    "build/editor/main.js.bak-old",
    "build/tests/x.js",
    "patcher/modatory/Another.bnzmap",
    "node_modules/electron/index.js",
    "../secret.js",
  ]) {
    assert.equal(isProgramFile(path), false, path);
  }
  assert.match(
    programProblems(["package.json", "local-settings.json"]).join("\n"),
    /"local-settings\.json" must not be in the program\.[\s\S]*"build\/start\/main\.js" is missing/,
  );
});

test("everything the pages load goes in the program", () => {
  const names = new Set<string>();
  for (const app of ["editor", "patcher"]) {
    const page = `${app}/renderer/index.html`;
    names.add(page);
    for (const [, path] of read(page).matchAll(/(?:href|src)="([^"#]+\.(?:css|js|png|svg))"/g)) {
      names.add(relative(root, resolve(root, app, "renderer", path ?? "")).replaceAll("\\", "/"));
    }
  }
  const code = readdirSync(join(root, "editor", "renderer"), { recursive: true, encoding: "utf-8" }).filter((name) => name.endsWith(".ts"));
  for (const name of code) {
    for (const [, path] of read(`editor/renderer/${name}`).matchAll(/from "three\/addons\/([^"]+)"/g)) {
      names.add(`node_modules/three/examples/jsm/${path ?? ""}`);
    }
  }
  assert.ok(names.size > 10);
  const taken = takenByRecipe();
  for (const name of names) {
    assert.ok(isProgramFile(name), name);
    // The recipe has its own lines for three.js: the next test reads them.
    assert.ok(name.startsWith("node_modules/") || taken.some((pattern) => posix.matchesGlob(name, pattern)), `The recipe does not take "${name}".`);
  }
});

test("the files of an app.asar are read", () => {
  const list = Buffer.from(
    JSON.stringify({
      files: { "package.json": { size: 2, offset: "0" }, build: { files: { start: { files: { "main.js": { size: 1, offset: "2" } } } } } },
    }),
    "utf-8",
  );
  const start = Buffer.alloc(16);
  start.writeUInt32LE(8 + list.length, 4);
  start.writeUInt32LE(list.length, 12);
  const files = asarFiles(Buffer.concat([start, list, Buffer.from("{}x")]));
  assert.deepEqual([...files].map(([path, bytes]) => [path, bytes.toString()]), [["package.json", "{}"], ["build/start/main.js", "x"]]);
});

test("a file the program loads and does not have is named", () => {
  const files = new Map([
    [
      "editor/renderer/index.html",
      '<link rel="stylesheet" href="../../ui/a.css"><script type="importmap">{"imports":{"three/addons/":"../../lib/examples/"}}</script><script type="module" src="../../build/view.js"></script>',
    ],
    ["patcher/renderer/index.html", '<script type="module" src="../../build/view.js"></script>'],
    ["ui/a.css", ""],
    ["build/view.js", 'import {\n  A,\n} from "./a.js";\nexport * from "./b.js";'],
    ["build/a.js", 'import { C } from "three/addons/controls/C.js";'],
    ["build/b.js", ""],
    ["lib/examples/controls/C.js", ""],
    ["build/start/main.js", 'import { join } from "node:path";\nimport { app } from "electron";\nawait import("../editor/main.js");'],
    ["build/editor/main.js", 'new Worker(new URL("./worker.js", import.meta.url));'],
    ["build/editor/worker.js", ""],
    ["build/editor/ai/mcpServer.js", ""],
  ]);
  const problems = (): string[] => missingFiles((path) => files.get(path) ?? null);
  // The page of the patcher has no short name for three.js, so it cannot load the same code.
  assert.deepEqual(problems(), ['"three/addons/controls/C.js", loaded by "build/a.js", is no file of the program.']);
  files.set("build/a.js", 'import "./b.js";');
  assert.deepEqual(problems(), []);
  for (const [path, from] of [
    ["ui/a.css", "editor/renderer/index.html"],
    ["build/editor/worker.js", "build/editor/main.js"],
    ["build/editor/main.js", "build/start/main.js"],
  ] as const) {
    const text = files.get(path) ?? "";
    files.delete(path);
    assert.deepEqual(problems(), [`"${path}", loaded by "${from}", is missing from the program.`]);
    files.set(path, text);
  }
});

test("the parts of three.js the 3D view loads are named apart in the recipe", () => {
  // electron-builder always leaves out the folders named "examples", even when the recipe asks for them.
  assert.match(read("packaging/electron-builder.yml"), /^  - from: node_modules\/three\/examples\/jsm\r?\n    to: node_modules\/three\/examples\/jsm\r?$/m);
});

test("no file is taken out of the program to be copied beside it", () => {
  assert.doesNotMatch(read("packaging/electron-builder.yml"), /^\s*extra(?:Resources|Files):/m);
  // packaging/make.ts copies the icon for the shortcut of the patcher.
  assert.ok(read("packaging/installer.nsh").includes("resources\\patcher.ico"));
  assert.ok(read("packaging/make.ts").includes('"patcher.ico"'));
});

test("the installer offers both apps, and the installed folder shows them by their names", () => {
  const installer = read("packaging/installer.nsh");
  assert.ok(installer.includes('!define APP_EXECUTABLE_FILENAME "Kongrade Editor.exe"'));
  assert.ok(read("packaging/make.ts").includes('join(program, "Kongrade Editor.exe")'));
  assert.ok(installer.includes('CreateShortCut "$INSTDIR\\Kongrade Patcher.lnk" "$appExe" "--patcher" "$INSTDIR\\resources\\patcher.ico"'));
  for (const app of ["Kongrade Patcher", "Kongrade Editor"]) {
    assert.ok(installer.includes(`\${NSD_CreateCheckbox} 0 `) && new RegExp(`NSD_CreateCheckbox\\} .* "${app}"`).test(installer), app);
    assert.match(installer, new RegExp(`!insertmacro appShortcuts \\$wants\\w+ "${app}"`), app);
  }
});

test("the program is closed by Electron's own locks, and sends nothing", () => {
  const recipe = read("packaging/electron-builder.yml");
  for (const line of [
    "enableNodeOptionsEnvironmentVariable: false",
    "enableNodeCliInspectArguments: false",
    "onlyLoadAppFromAsar: true",
    "enableEmbeddedAsarIntegrityValidation: true",
    "grantFileProtocolExtraPrivileges: false",
    "publish: null",
    "perMachine: true",
  ]) {
    assert.ok(recipe.includes(line), line);
  }
  // The actions of GitHub are named by their fingerprint. The name of a version could be given to other code later.
  for (const workflow of readdirSync(join(root, ".github", "workflows"))) {
    for (const [, action] of read(`.github/workflows/${workflow}`).matchAll(/uses: (\S+)/g)) {
      assert.match(action ?? "", /^actions\/[a-z-]+@[0-9a-f]{40}$/, workflow);
    }
  }
});

test("the authors' private folder is neither in Git nor in the program", () => {
  assert.ok(read(".gitignore").split(/\r?\n/).includes("private/"));
  assert.ok(programProblems(["private/notes/PROJECT-DECISIONS.md"]).some((problem) => problem.includes("private/notes/PROJECT-DECISIONS.md")));
});
