/**
 * What the two apps let their windows do.
 * - A window only reads the files of its own page (core/app/localOnly.ts).
 * - A file is read once its size is known.
 * - A program of Windows is started by its whole path.
 */

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isOwnAddress, keepLocal, pageAddress, pageFolders } from "../../core/app/localOnly.ts";
import { readUserFile } from "../../core/app/readUserFile.ts";
import { systemProgram } from "../../core/app/systemPrograms.ts";
import { runCommand } from "../../editor/ai/appLinks/runCommand.ts";
import { temporaryFolder } from "../support/temporaryFolder.ts";

const ROOT = resolve("some folder", "Kongrade");
const FOLDERS = pageFolders(ROOT, "patcher");
const address = (...path: string[]): string => `app://kongrade/${path.join("/")}`;

test("a page reaches its own files and what it made, nothing else on this computer or outside", () => {
  for (const own of [
    address("patcher", "renderer", "index.html"),
    `${address("ui", "tokens.css")}?v=1#top`,
    address("build", "patcher", "renderer", "patcher.js"),
    address("node_modules", "three", "build", "three.module.js"),
    "data:image/png;base64,AA",
    "blob:app://kongrade/1234",
  ]) {
    assert.equal(isOwnAddress(own, ROOT, FOLDERS), true, own);
  }
  for (const other of [
    "https://example.com", "http://localhost:80", "ws://example.com", "ftp://example.com", "javascript:alert(1)", "//example.com", "",
    "file:///C:/Windows/win.ini", "file:///etc/passwd", "file://server/share/picture.png", "file:////server/share/picture.png",
    address("local-settings.json"),
    address("editor", "renderer", "index.html"),
    address("node_modules", "electron", "index.js"),
    address("patcher", "renderer-other", "x.html"),
    `${address("ui")}/../local-settings.json`, `${address("ui")}/%2e%2e/local-settings.json`, `${address("ui")}/..%2flocal-settings.json`, `${address("ui")}/..%5clocal-settings.json`,
    "app://elsewhere/ui/tokens.css", "app:///ui/tokens.css", "app://kongrade:80/ui/tokens.css", "app://kongrade/C:/Windows/win.ini", "app://kongrade/ui/tokens.css:hidden", "app://kongrade//server/share/x.css",
    pathToFileURL(join(ROOT, "ui", "tokens.css")).href, pathToFileURL(join(ROOT, "patcher", "renderer", "index.html")).href,
  ]) {
    assert.equal(isOwnAddress(other, ROOT, FOLDERS), false, other);
  }
});

test("a window's session refuses every right, download and address that is not its page's", () => {
  let ask: (contents: unknown, permission: unknown, done: (granted: boolean) => void) => void = () => assert.fail();
  let check: () => boolean = () => true;
  let before: (request: { readonly url: string }, done: (answer: { cancel: boolean }) => void) => void = () => assert.fail();
  let download: (event: { preventDefault(): void }) => void = () => assert.fail();
  let served = "";
  keepLocal(
    {
      setPermissionRequestHandler: (handler) => (ask = handler),
      setPermissionCheckHandler: (handler) => (check = handler),
      on: (_event, listener) => (download = listener),
      webRequest: { onBeforeRequest: (listener) => (before = listener) },
      protocol: { handle: (scheme) => (served = scheme) },
    },
    ROOT,
    "patcher",
  );
  assert.equal(served, "app");
  ask(null, "media", (granted) => assert.equal(granted, false));
  assert.equal(check(), false);
  let stopped = false;
  download({ preventDefault: () => (stopped = true) });
  assert.equal(stopped, true);
  before({ url: "https://example.com/?secret" }, ({ cancel }) => assert.equal(cancel, true));
  before({ url: address("patcher", "renderer", "index.html") }, ({ cancel }) => assert.equal(cancel, false));
});

test("the editor can hold the mouse for its first person view, and no page has another right", () => {
  const granted = (app: "editor" | "patcher", permission: string): boolean => {
    let answer = false;
    const nothing = (): void => undefined;
    keepLocal(
      {
        setPermissionRequestHandler: (handler) => handler(null, permission, (isGranted) => (answer = isGranted)),
        setPermissionCheckHandler: nothing,
        on: nothing,
        webRequest: { onBeforeRequest: nothing },
        protocol: { handle: nothing },
      },
      ROOT,
      app,
    );
    return answer;
  };
  assert.equal(granted("editor", "pointerLock"), true);
  assert.equal(granted("patcher", "pointerLock"), false);
  for (const permission of ["media", "geolocation", "notifications", "clipboard-read", "keyboardLock", "fullscreen", "openExternal", "unknown"]) {
    assert.equal(granted("editor", permission), false, permission);
  }
});

test("a page's address gives its file, with its kind, and nothing else of the project", async (context) => {
  const root = temporaryFolder(context);
  for (const [name, text] of [
    ["patcher/renderer/index.html", "<p>page</p>"],
    ["ui/tokens.css", "p {}"],
    ["ui/notes.md", "notes"],
    ["local-settings.json", "{}"],
  ] as const) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), text);
  }
  let answer: (request: { readonly url: string }) => Promise<Response> = () => assert.fail();
  const nothing = (): void => undefined;
  keepLocal(
    {
      setPermissionRequestHandler: nothing,
      setPermissionCheckHandler: nothing,
      on: nothing,
      webRequest: { onBeforeRequest: nothing },
      protocol: { handle: (_scheme, handler) => (answer = handler) },
    },
    root,
    "patcher",
  );
  const page = await answer({ url: pageAddress("patcher") });
  assert.equal(await page.text(), "<p>page</p>");
  assert.equal(page.headers.get("content-type"), "text/html; charset=utf-8");
  assert.equal((await answer({ url: address("ui", "tokens.css") })).headers.get("content-type"), "text/css; charset=utf-8");
  for (const [url, status] of [
    [address("ui", "missing.css"), 404],
    [address("ui", "notes.md"), 403],
    [address("local-settings.json"), 403],
    [address("ui", "..%2flocal-settings.json"), 403],
  ] as const) {
    assert.equal((await answer({ url })).status, status, url);
  }
});

test("a file too large is not read", () => {
  const self = fileURLToPath(import.meta.url);
  assert.ok(readUserFile(self).length > 100);
  assert.throws(() => readUserFile(self, 100), /too large/);
});

test("a program left in the current folder never runs in the place of Windows' own", { skip: process.platform !== "win32" }, async (context) => {
  for (const name of ["tasklist", "attrib"] as const) {
    assert.ok(existsSync(systemProgram(name)), name);
  }
  const folder = temporaryFolder(context);
  // A harmless program, with the name of another one. It writes the name of this computer.
  copyFileSync(join(dirname(systemProgram("tasklist")), "hostname.exe"), join(folder, "tasklist.exe"));
  // The command of an AI app. It starts a program of Windows by its name alone.
  const command = join(folder, "command.cmd");
  writeFileSync(command, `@cd /d "%~dp0"\r\n@tasklist /NH /FO CSV /FI "PID eq ${process.pid}"\r\n`);
  // Some terminals already protect all their programs. The test takes this protection away, because most computers do
  // not have it.
  const env = { ...process.env };
  delete env["NoDefaultCurrentDirectoryInExePath"];
  const own = new RegExp(`"${process.pid}"`);
  const output = (program: string, words: readonly string[], shell: boolean): Promise<string> =>
    new Promise((done) => execFile(program, words, { cwd: folder, env, windowsHide: true, shell }, (_error, text) => done(text)));
  assert.match(await output(systemProgram("tasklist"), ["/NH", "/FO", "CSV", "/FI", `PID eq ${process.pid}`], false), own);
  assert.match((await runCommand(command, [], env)).output, own);
  // Without the protection of the apps, the same command starts the planted program. So the check above really tests
  // something.
  assert.doesNotMatch(await output(`"${command}"`, [], true), own);
});
